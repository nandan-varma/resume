import { actions } from "astro:actions";
import {
  Database,
  Download,
  FileText,
  Keyboard,
  LogOut,
  Palette,
  PenLine,
  Trash2,
  UserRound,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";
import { PAPERS } from "@/lib/layout";
import { type Prefs, RULES_MAX } from "@/lib/resume";
import { applyTheme, savedTheme, type ThemeChoice } from "@/lib/theme";
import { SaveBadge } from "./EditorBar";
import { Button } from "./ui/button";
import Segmented from "./ui/Segmented";
import { useDoc } from "./useDoc";

type Props = {
  prefs: Prefs;
  user: { name: string; email: string };
  resumes: number;
  credits: { used: number; limit: number; resetsInHours: number };
};

const TONES: Record<Prefs["tone"], { label: string; example: string }> = {
  plain: {
    label: "Plain",
    example: "Built a billing service that processes 1.2M invoices a month.",
  },
  confident: {
    label: "Confident",
    example:
      "Led the billing service rebuild, now processing 1.2M invoices a month with no data loss.",
  },
  warm: {
    label: "Warm",
    example:
      "I loved owning the billing service, which now handles 1.2M invoices a month.",
  },
};

const RULE_IDEAS = [
  "Never use an em dash.",
  "Keep every bullet to one line.",
  "Do not mention my first internship.",
  "Prefer my newest projects.",
];

function Card({
  Icon,
  title,
  children,
  tone,
}: {
  Icon: typeof Palette;
  title: string;
  children: ReactNode;
  tone?: "danger";
}) {
  return (
    <section
      className={cn(
        "rounded-xl border bg-card p-5 [animation:rise_0.35s_backwards]",
        tone === "danger" &&
          "border-[color-mix(in_srgb,var(--destructive)_40%,var(--border))]",
      )}
    >
      <h2
        className={cn(
          "flex items-center gap-2 font-display text-xl font-semibold tracking-[-0.01em]",
          tone === "danger" && "text-[var(--destructive)]",
        )}
      >
        <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
        {title}
      </h2>
      <div className="mt-4 grid gap-4">{children}</div>
    </section>
  );
}

const Kbd = ({ children }: { children: ReactNode }) => (
  <kbd className="rounded border bg-muted px-1.5 py-0.5 font-sans text-xs">
    {children}
  </kbd>
);

export default function SettingsPage({ prefs, user, resumes, credits }: Props) {
  const doc = useDoc(prefs, async (p) => {
    const { error } = await actions.savePrefs({ prefs: p });
    return error?.message ?? null;
  });
  const [theme, setTheme] = useState<ThemeChoice>("system");
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);

  const [mod, setMod] = useState("Ctrl");

  useEffect(() => {
    setTheme(savedTheme());
    setMod(/Mac/.test(navigator.userAgent) ? "⌘" : "Ctrl");
  }, []);

  const pickTheme = (choice: ThemeChoice) => {
    setTheme(choice);
    applyTheme(choice);
  };

  const download = async () => {
    const { data, error } = await actions.exportData();
    if (error || !data) {
      toast.error(error?.message ?? "Could not prepare your data.");
      return;
    }
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `jobmatch-data-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Downloaded");
  };

  const remove = async () => {
    setDeleting(true);
    const { error } = await actions.deleteAccount({ confirm: typed });
    if (error) {
      toast.error(error.message);
      setDeleting(false);
      return;
    }
    window.location.assign("/");
  };

  const signOut = async () => {
    const { authClient } = await import("@/lib/auth-client");
    await authClient.signOut();
    window.location.assign("/");
  };

  const rules = doc.doc.rules;
  const matches = typed.trim().toLowerCase() === user.email.toLowerCase();

  return (
    <div className="grid max-w-3xl gap-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h1 className="page-title">Settings</h1>
        <SaveBadge status={doc.status} error={doc.error} retry={doc.retry} />
      </div>

      <Card Icon={Palette} title="Appearance">
        <Segmented<ThemeChoice>
          legend="Theme"
          name="theme"
          value={theme}
          onChange={pickTheme}
          options={[
            { value: "system", label: "Auto" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
        />
      </Card>

      <Card Icon={FileText} title="Page">
        <Segmented<Prefs["paper"]>
          legend="Paper"
          name="paper"
          value={doc.doc.paper}
          onChange={(paper) => doc.edit("paper", (d) => (d.paper = paper))}
          options={[
            { value: "a4", label: PAPERS.a4.label, hint: "210 × 297 mm" },
            {
              value: "letter",
              label: PAPERS.letter.label,
              hint: "8.5 × 11 in",
            },
          ]}
        />
        <Segmented<"1" | "2">
          legend="Length"
          name="pages"
          value={String(doc.doc.pages) as "1" | "2"}
          onChange={(v) =>
            doc.edit("pages", (d) => {
              d.pages = v === "2" ? 2 : 1;
            })
          }
          options={[
            { value: "1", label: "1 page", hint: "Early career" },
            { value: "2", label: "2 pages", hint: "10+ years" },
          ]}
        />
      </Card>

      <Card Icon={PenLine} title="Writing">
        <Segmented<Prefs["tone"]>
          legend="Tone"
          name="tone"
          value={doc.doc.tone}
          onChange={(tone) => doc.edit("tone", (d) => (d.tone = tone))}
          options={(Object.keys(TONES) as Prefs["tone"][]).map((value) => ({
            value,
            label: TONES[value].label,
          }))}
        />
        <p
          key={doc.doc.tone}
          className="rounded-lg bg-callout px-3 py-2.5 text-muted-foreground [animation:fade_0.25s_backwards]"
        >
          {TONES[doc.doc.tone].example}
        </p>
        <div className="grid gap-1.5">
          <label htmlFor="rules" className="font-medium">
            Rules
          </label>
          <textarea
            id="rules"
            value={rules}
            maxLength={RULES_MAX}
            onChange={(e) =>
              doc.edit("rules", (d) => (d.rules = e.target.value))
            }
            placeholder="Never mention my first internship."
            className="field h-auto min-h-20 resize-none py-2 leading-relaxed [field-sizing:content]"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {RULE_IDEAS.filter((idea) => !rules.includes(idea)).map((idea) => (
              <button
                key={idea}
                type="button"
                disabled={rules.length + idea.length + 1 > RULES_MAX}
                onClick={() =>
                  doc.edit(`rules-add:${idea}`, (d) => {
                    d.rules = `${d.rules.trim()}${d.rules.trim() ? " " : ""}${idea}`;
                  })
                }
                className="press rounded-full border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40"
              >
                + {idea}
              </button>
            ))}
            <span className="ml-auto text-xs text-muted-foreground tabular-nums">
              {rules.length}/{RULES_MAX}
            </span>
          </div>
        </div>
      </Card>

      <Card Icon={UserRound} title="Account">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full bg-muted font-semibold">
            {(user.name || user.email).charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{user.name || user.email}</p>
            {user.name && (
              <p className="truncate text-muted-foreground">{user.email}</p>
            )}
          </div>
          <Button variant="outline" onClick={signOut}>
            <LogOut /> Sign out
          </Button>
        </div>
        <div
          className="grid gap-1.5"
          title="Writing a resume or letter, and reading a PDF, use one each"
        >
          <div className="flex items-center justify-between text-muted-foreground">
            <span>AI today</span>
            <span className="tabular-nums">
              {credits.used} / {credits.limit} · resets in{" "}
              {credits.resetsInHours}h
            </span>
          </div>
          <div
            className="h-1.5 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label="AI use today"
            aria-valuenow={credits.used}
            aria-valuemin={0}
            aria-valuemax={credits.limit}
          >
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-700",
                credits.used >= credits.limit ? "bg-destructive" : "bg-primary",
              )}
              style={{
                width: `${Math.min(100, (credits.used / credits.limit) * 100)}%`,
              }}
            />
          </div>
        </div>
      </Card>

      <Card Icon={Keyboard} title="Shortcuts">
        <dl className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
          {(
            [
              ["Search", `${mod} K`],
              ["Undo", `${mod} Z`],
              ["Redo", `⇧ ${mod} Z`],
              ["Move bullet", "Alt ↑ ↓"],
              ["Browser menu", "Shift + right-click"],
            ] as const
          ).map(([label, keys]) => (
            <div
              key={label}
              className="flex items-center justify-between gap-3"
            >
              <dt className="text-muted-foreground">{label}</dt>
              <dd>
                <Kbd>{keys}</Kbd>
              </dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card Icon={Database} title="Data">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={download}>
            <Download /> Download
          </Button>
          {!confirming && (
            <Button variant="destructive" onClick={() => setConfirming(true)}>
              <Trash2 /> Delete account
            </Button>
          )}
        </div>
        {confirming && (
          <div className="grid gap-3 [animation:rise_0.25s_backwards]">
            <p>
              Deletes {resumes} {resumes === 1 ? "resume" : "resumes"} and your
              profile for good.
            </p>
            <label className="grid gap-1.5">
              <span className="text-muted-foreground">
                Type{" "}
                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                  {user.email}
                </span>{" "}
                to confirm
              </span>
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                className="field"
                aria-label="Your email"
              />
            </label>
            <div className="flex gap-2">
              <Button
                variant="destructive"
                disabled={!matches || deleting}
                onClick={remove}
                className={cn(
                  matches &&
                    "bg-destructive text-white hover:bg-destructive/90",
                )}
              >
                <Trash2 /> {deleting ? "Deleting…" : "Delete everything"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setConfirming(false);
                  setTyped("");
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
