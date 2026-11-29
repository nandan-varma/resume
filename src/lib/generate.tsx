import { actions } from "astro:actions";
import { navigate } from "astro:transitions/client";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import GenerationToast from "@/components/GenerationToast";
import { DISCARD_EVENT } from "@/components/useDoc";
import { queryClient } from "./query";
import type { Resume } from "./resume";
import type { Status } from "./status";

export type Step = { label: string; at: number };
export type Kind = "tailor" | "letter" | "import";

export type Generation = {
  id: string;
  key: string;
  kind: Kind;
  title: string;
  steps: Step[];
  startedAt: number;
  phase: "running" | "done" | "error";
  /** Done: what the toast says and where "Open" goes. Error: what went wrong. */
  message?: string;
  href?: string;
  retry: () => void;
};

const store = new Map<string, Generation>();
const subscribers = new Set<() => void>();
const emit = () => {
  for (const notify of subscribers) {
    notify();
  }
};
const subscribe = (notify: () => void) => {
  subscribers.add(notify);
  return () => {
    subscribers.delete(notify);
  };
};

const running = (key: string) =>
  [...store.values()].some((g) => g.key === key && g.phase === "running");

/** One generation, live, for its toast. */
export const useGeneration = (id: string) =>
  useSyncExternalStore(subscribe, () => store.get(id));

/** Whether something with this key is being generated right now (to disable a button). */
export const useRunning = (key: string) =>
  useSyncExternalStore(
    subscribe,
    () => running(key),
    () => false,
  );

export const dismissGeneration = (id: string) => {
  toast.dismiss(id);
  store.delete(id);
  emit();
};

const STAY = 20_000;

const TAILOR_STEPS: Step[] = [
  { label: "Reading the job", at: 0 },
  { label: "Matching your experience", at: 5 },
  { label: "Picking your best work", at: 13 },
  { label: "Fitting the page", at: 24 },
  { label: "Writing your letter", at: 34 },
];
const LETTER_STEPS: Step[] = [
  { label: "Reading the job", at: 0 },
  { label: "Writing", at: 3 },
  { label: "Checking the facts", at: 12 },
];
const IMPORT_STEPS: Step[] = [
  { label: "Reading", at: 0 },
  { label: "Finding your experience", at: 4 },
  { label: "Organizing", at: 10 },
];

type Outcome = { message?: string; href?: string };

/**
 * Run one piece of slow, AI-powered work in the background. It shows as a toast
 * on the right (they stack), the page stays usable, and the caches that show its
 * result are updated the moment it finishes.
 */
function generate(
  spec: Pick<Generation, "key" | "kind" | "title" | "steps">,
  work: () => Promise<Outcome>,
) {
  if (running(spec.key)) {
    toast.info("Already working on it");
    return;
  }
  const id = `${spec.kind}:${spec.key}:${Date.now()}`;
  const show = (duration: number) => {
    // Dismissed while it ran? Then it stays dismissed.
    if (store.has(id)) {
      toast.custom(() => <GenerationToast id={id} />, {
        id,
        duration,
        unstyled: true,
      });
    }
  };
  const patch = (change: Partial<Generation>) => {
    const current = store.get(id);
    if (current) {
      store.set(id, { ...current, ...change });
      emit();
    }
  };
  const retry = () => {
    dismissGeneration(id);
    generate(spec, work);
  };
  store.set(id, {
    ...spec,
    id,
    startedAt: Date.now(),
    phase: "running",
    retry,
  });
  emit();
  show(Number.POSITIVE_INFINITY);

  work().then(
    (outcome) => {
      patch({ ...outcome, phase: "done" });
      show(STAY);
    },
    (error: unknown) => {
      patch({
        phase: "error",
        message:
          error instanceof Error && error.message
            ? error.message
            : "Something went wrong.",
      });
      show(Number.POSITIVE_INFINITY);
    },
  );
}

/** Fetch the current page again (the server renders it) without adding a history entry. */
export const refreshIfOn = (where: RegExp) => {
  if (where.test(location.pathname)) {
    navigate(location.pathname + location.search, { history: "replace" });
  }
};

const announce = (detail: object) =>
  window.dispatchEvent(new CustomEvent("generated", { detail }));

/** A new resume and cover letter for one job. */
export function startTailor(job: {
  talloId: string;
  title: string;
  company: string;
}) {
  generate(
    {
      key: `tailor:${job.talloId}`,
      kind: "tailor",
      title: `${job.title} · ${job.company}`,
      steps: TAILOR_STEPS,
    },
    async () => {
      // A new version replaces what is saved, so a pending autosave must not land after it.
      window.dispatchEvent(new Event(DISCARD_EVENT));
      const { data, error } = await actions.tailor({ talloId: job.talloId });
      if (error) {
        throw new Error(error.message);
      }
      // Everything that shows this job learns it has a resume now.
      queryClient.setQueryData<Record<string, Status>>(["made"], (old) => ({
        ...old,
        [job.talloId]: "ready",
      }));
      queryClient.invalidateQueries({ queryKey: ["job"] });
      queryClient.invalidateQueries({ queryKey: ["resumes"] });
      try {
        sessionStorage.setItem("tailorNotes", JSON.stringify(data.notes));
      } catch {
        // Private mode: the notes are just not shown.
      }
      // Pages the server renders: fetch again if you are looking at one that shows this job.
      refreshIfOn(/^\/(resumes|jobs\/)/);
      return {
        message: "Resume ready",
        href: `/resumes/${data.id}?new=1`,
      };
    },
  );
}

/** A cover letter for a resume you already have. */
export function startLetter(app: { id: string; title: string }) {
  generate(
    {
      key: `letter:${app.id}`,
      kind: "letter",
      title: app.title,
      steps: LETTER_STEPS,
    },
    async () => {
      const { data, error } = await actions.writeLetter({ id: app.id });
      if (error) {
        throw new Error(error.message);
      }
      announce({ kind: "letter", id: app.id, letter: data.letter });
      return { message: "Letter ready", href: `/resumes/${app.id}?tab=letter` };
    },
  );
}

/** Read an uploaded PDF or pasted text into the profile. */
export function startImport(source: { file: File } | { text: string }) {
  generate(
    {
      key: "import",
      kind: "import",
      title: "Your resume",
      steps: IMPORT_STEPS,
    },
    async () => {
      let result: {
        data?: { resume: Resume; notes: string[] };
        error?: { message: string };
      };
      if ("file" in source) {
        const form = new FormData();
        form.set("file", source.file);
        result = await actions.importResume(form);
      } else {
        result = await actions.importResumeText({ text: source.text });
      }
      if (result.error || !result.data) {
        throw new Error(result.error?.message ?? "Couldn't read that resume.");
      }
      announce({ kind: "import", ...result.data });
      return {
        message:
          result.data.notes.length > 0
            ? result.data.notes.join(" ")
            : "Resume read",
        href: "/profile",
      };
    },
  );
}

/** Listen for finished generations (the editors apply them as undoable edits). */
export const onGenerated = <T extends { kind: Kind }>(
  kind: T["kind"],
  handler: (detail: T) => void,
) => {
  const listener = (e: Event) => {
    const detail = (e as CustomEvent<T>).detail;
    if (detail.kind === kind) {
      handler(detail);
    }
  };
  window.addEventListener("generated", listener);
  return () => window.removeEventListener("generated", listener);
};

export { navigate };
