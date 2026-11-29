import { ActionError, defineAction } from "astro:actions";
import { z } from "astro/zod";
import { and, desc, eq } from "drizzle-orm";
import { extractText, getDocumentProxy } from "unpdf";
import { db, schema } from "@/db";
import {
  resumeFromText,
  suggestSearches,
  tailorResume,
  writeLetter,
} from "@/lib/ai";
import { withCredit } from "@/lib/credits";
import { jobDetail } from "@/lib/job-detail";
import {
  defaultPrefs,
  emptyResume,
  hasContent,
  mergeImport,
  Prefs,
  Resume,
  tidy,
} from "@/lib/resume";
import { STATUSES } from "@/lib/status";
import { fingerprint } from "@/lib/suggestions";
import { getJob, TalloError } from "@/lib/tallo";

const MAX_PDF_BYTES = 5 * 1024 * 1024;

const requireUser = (locals: App.Locals) => {
  if (!locals.user) {
    throw new ActionError({
      code: "UNAUTHORIZED",
      message: "Sign in first.",
    });
  }
  return locals.user;
};

/** A Tallo read that says "busy" or "down" when it is, instead of "no longer listed". */
const fromTallo = async <T>(read: () => Promise<T>) => {
  try {
    return await read();
  } catch (e) {
    if (e instanceof TalloError) {
      throw new ActionError({
        code: e.kind === "busy" ? "TOO_MANY_REQUESTS" : "SERVICE_UNAVAILABLE",
        message: e.message,
      });
    }
    throw e;
  }
};

const getProfile = (userId: string) =>
  db.query.profile.findFirst({ where: eq(schema.profile.userId, userId) });

const saveProfile = (
  userId: string,
  values: Partial<{ resume: Resume; prefs: Prefs }>,
) =>
  db
    .insert(schema.profile)
    .values({ userId, resume: emptyResume(), prefs: defaultPrefs(), ...values })
    .onConflictDoUpdate({ target: schema.profile.userId, set: values });

/**
 * Reading a resume only reads it: nothing is saved here. The editor applies the
 * result as an undoable edit and autosaves, so there is one way a profile changes.
 */
const readResume = (userId: string, text: string) =>
  withCredit(userId, async () => {
    let read: Awaited<ReturnType<typeof resumeFromText>>;
    try {
      read = await resumeFromText(text);
    } catch {
      throw new ActionError({
        code: "BAD_REQUEST",
        message: "Couldn't read that resume. Try again or paste the text.",
      });
    }
    // Saved here, not only in the open editor, so an import finishes even if you leave the page.
    const existing = Resume.parse((await getProfile(userId))?.resume ?? {});
    const resume = tidy(mergeImport(existing, read.resume));
    await saveProfile(userId, { resume });
    return { resume, notes: read.notes };
  });

const ownedApplication = (userId: string, id: string) =>
  and(eq(schema.application.id, id), eq(schema.application.userId, userId));

export const server = {
  /** Read an uploaded PDF and turn it into a structured resume. */
  importResume: defineAction({
    accept: "form",
    input: z.object({
      file: z
        .instanceof(File)
        .refine((f) => f.type === "application/pdf", "Upload a PDF.")
        .refine((f) => f.size <= MAX_PDF_BYTES, "Over 5 MB."),
    }),
    handler: async ({ file }, { locals }) => {
      const user = requireUser(locals);
      const pdf = await getDocumentProxy(
        new Uint8Array(await file.arrayBuffer()),
      );
      const { text } = await extractText(pdf, { mergePages: true });
      if (text.trim().length < 50) {
        throw new ActionError({
          code: "BAD_REQUEST",
          message: "No text found. Is it a scan?",
        });
      }
      return readResume(user.id, text);
    },
  }),

  /** Read pasted resume text and turn it into a structured resume. */
  importResumeText: defineAction({
    input: z.object({
      text: z.string().trim().min(50, "Paste a bit more.").max(40_000),
    }),
    handler: async ({ text }, { locals }) => {
      const user = requireUser(locals);
      return readResume(user.id, text);
    },
  }),

  saveResume: defineAction({
    input: z.object({ resume: Resume }),
    handler: async ({ resume }, { locals }) => {
      await saveProfile(requireUser(locals).id, { resume: tidy(resume) });
    },
  }),

  /** Search ideas for the signed-in user, cached until their resume changes. */
  suggestedSearches: defineAction({
    input: z.object({ refresh: z.boolean().default(false) }),
    handler: async ({ refresh }, { locals }) => {
      const user = requireUser(locals);
      const profile = await getProfile(user.id);
      const resume = Resume.parse(profile?.resume ?? {});
      if (!(profile && hasContent(resume))) {
        return [];
      }

      const key = await fingerprint(resume);
      if (!refresh && profile.suggestions?.key === key) {
        return profile.suggestions.searches;
      }
      const searches = await withCredit(user.id, () => suggestSearches(resume));
      // An empty answer means the model failed; do not remember it as the answer.
      if (searches.length > 0) {
        await db
          .update(schema.profile)
          .set({ suggestions: { key, searches } })
          .where(eq(schema.profile.userId, user.id));
      }
      return searches;
    },
  }),

  savePrefs: defineAction({
    input: z.object({ prefs: Prefs }),
    handler: async ({ prefs }, { locals }) => {
      await saveProfile(requireUser(locals).id, { prefs });
    },
  }),

  /** The job panel for the search page's side view. */
  jobDetail: defineAction({
    input: z.object({ id: z.string().min(1) }),
    handler: async ({ id }, { locals }) => {
      const detail = await fromTallo(() =>
        jobDetail(locals.user?.id ?? null, id),
      );
      if (!detail) {
        throw new ActionError({
          code: "NOT_FOUND",
          message: "This job is no longer listed.",
        });
      }
      return detail;
    },
  }),

  /** Everything we hold about the user, as one file they can keep. */
  exportData: defineAction({
    handler: async (_input, { locals }) => {
      const user = requireUser(locals);
      const profile = await getProfile(user.id);
      const applications = await db.query.application.findMany({
        where: eq(schema.application.userId, user.id),
        orderBy: desc(schema.application.createdAt),
      });
      return {
        exportedAt: new Date().toISOString(),
        account: { name: user.name, email: user.email },
        profile: profile
          ? {
              resume: Resume.parse(profile.resume),
              preferences: Prefs.parse(profile.prefs),
            }
          : null,
        resumes: applications.map((a) => ({
          role: a.role,
          company: a.company,
          applyUrl: a.applyUrl,
          status: a.status,
          statusChangedAt: a.statusAt.toISOString(),
          createdAt: a.createdAt.toISOString(),
          match: a.match,
          resume: Resume.parse(a.resume),
          coverLetter: a.coverLetter,
        })),
      };
    },
  }),

  /** Permanently deletes the account and everything in it. The user must type their email. */
  deleteAccount: defineAction({
    input: z.object({ confirm: z.string() }),
    handler: async ({ confirm }, { locals }) => {
      const user = requireUser(locals);
      if (confirm.trim().toLowerCase() !== user.email.toLowerCase()) {
        throw new ActionError({
          code: "BAD_REQUEST",
          message: "That does not match your email, so nothing was deleted.",
        });
      }
      await db
        .delete(schema.application)
        .where(eq(schema.application.userId, user.id));
      await db.delete(schema.profile).where(eq(schema.profile.userId, user.id));
      await db.delete(schema.session).where(eq(schema.session.userId, user.id));
      await db.delete(schema.account).where(eq(schema.account.userId, user.id));
      await db
        .delete(schema.verification)
        .where(eq(schema.verification.identifier, user.email));
      await db.delete(schema.user).where(eq(schema.user.id, user.id));
    },
  }),

  /** Short list of the user's resumes, for quick jump. */
  listResumes: defineAction({
    handler: async (_input, { locals }) => {
      const user = requireUser(locals);
      return db.query.application.findMany({
        where: eq(schema.application.userId, user.id),
        columns: { id: true, role: true, company: true },
        orderBy: desc(schema.application.createdAt),
        limit: 50,
      });
    },
  }),

  /** Match the profile against a posting and write a tailored resume and letter. */
  tailor: defineAction({
    input: z.object({ talloId: z.string().min(1) }),
    handler: async ({ talloId }, { locals }) => {
      const user = requireUser(locals);
      const profile = await getProfile(user.id);
      if (!(profile && hasContent(profile.resume))) {
        throw new ActionError({
          code: "PRECONDITION_FAILED",
          message: "Add your details first.",
        });
      }
      const job = await fromTallo(() => getJob(talloId));
      if (!job) {
        throw new ActionError({
          code: "NOT_FOUND",
          message: "This job is no longer listed.",
        });
      }
      if (!job.description) {
        throw new ActionError({
          code: "PRECONDITION_FAILED",
          message:
            "This posting has no description, so there is nothing to tailor your resume to.",
        });
      }

      const { description } = job;
      const tailored = await withCredit(user.id, () =>
        tailorResume({
          posting: { title: job.title, company: job.company, description },
          resume: Resume.parse(profile.resume),
          prefs: Prefs.parse(profile.prefs),
        }),
      );
      const { match, resume: tailoredResume, coverLetter, notes } = tailored;
      const resume = tidy(tailoredResume);

      const fields = {
        company: job.company,
        role: job.title,
        applyUrl: job.applyUrl ?? "",
        match,
        resume,
        coverLetter,
      };
      const [row] = await db
        .insert(schema.application)
        .values({
          id: crypto.randomUUID(),
          userId: user.id,
          talloId,
          statusAt: new Date(),
          ...fields,
        })
        .onConflictDoUpdate({
          target: [schema.application.userId, schema.application.talloId],
          set: fields,
        })
        .returning({ id: schema.application.id });
      return { id: row.id, notes };
    },
  }),

  /**
   * Write the cover letter again for a resume. Nothing is saved here: the editor
   * applies the letter as an undoable edit and autosaves it.
   */
  writeLetter: defineAction({
    input: z.object({ id: z.string() }),
    handler: async ({ id }, { locals }) => {
      const user = requireUser(locals);
      const row = await db.query.application.findFirst({
        where: ownedApplication(user.id, id),
      });
      if (!row) {
        throw new ActionError({
          code: "NOT_FOUND",
          message: "Resume not found.",
        });
      }
      const job = await fromTallo(() => getJob(row.talloId));
      if (!job?.description) {
        throw new ActionError({
          code: "NOT_FOUND",
          message: job
            ? "This posting has no description, so we can't write a letter for it."
            : "This job is no longer listed, so we can't write a letter for it.",
        });
      }
      const prefs = Prefs.parse((await getProfile(user.id))?.prefs ?? {});
      // Failing to produce a good letter throws, which gives the credit back.
      const letter = await withCredit(user.id, async () => {
        const written = await writeLetter({
          posting: {
            title: job.title,
            company: job.company,
            description: job.description ?? "",
          },
          resume: Resume.parse(row.resume),
          prefs,
        });
        if (!written) {
          throw new ActionError({
            code: "BAD_REQUEST",
            message: "Couldn't write a valid letter. Try again.",
          });
        }
        return written;
      });
      // Saved here too, so the letter is there even if you left the page while it was written.
      await db
        .update(schema.application)
        .set({ coverLetter: letter })
        .where(ownedApplication(user.id, id));
      return { letter };
    },
  }),

  saveApplication: defineAction({
    input: z.object({
      id: z.string(),
      resume: Resume,
      coverLetter: z.string(),
    }),
    handler: async ({ id, resume, coverLetter }, { locals }) => {
      const user = requireUser(locals);
      await db
        .update(schema.application)
        .set({ resume: tidy(resume), coverLetter })
        .where(ownedApplication(user.id, id));
    },
  }),

  /** Move an application to another stage, remembering when. */
  setStatus: defineAction({
    input: z.object({ id: z.string(), status: z.enum(STATUSES) }),
    handler: async ({ id, status }, { locals }) => {
      const user = requireUser(locals);
      await db
        .update(schema.application)
        .set({ status, statusAt: new Date() })
        .where(ownedApplication(user.id, id));
    },
  }),

  deleteApplication: defineAction({
    input: z.object({ id: z.string() }),
    handler: async ({ id }, { locals }) => {
      const user = requireUser(locals);
      await db.delete(schema.application).where(ownedApplication(user.id, id));
    },
  }),
};
