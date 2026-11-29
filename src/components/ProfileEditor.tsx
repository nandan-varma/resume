import { actions } from "astro:actions";
import {
  ArrowRight,
  Check,
  ClipboardPaste,
  FileUp,
  Loader2,
  PenLine,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";
import { onGenerated, startImport, useRunning } from "@/lib/generate";
import { queryClient } from "@/lib/query";
import {
  completeness,
  mergeImport,
  type Prefs,
  type Resume,
} from "@/lib/resume";
import { SaveBadge, UndoRedo } from "./EditorBar";
import ResumeSheet from "./ResumeSheet";
import { Button } from "./ui/button";
import { buttonVariants } from "./ui/variants";
import { useDoc } from "./useDoc";

type Props = { resume: Resume; prefs: Prefs; welcome: boolean };

const Panel = ({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) => (
  <section className="rounded-xl border bg-card p-4">
    <h3 className="font-display text-lg font-semibold tracking-[-0.01em]">
      {title}
    </h3>
    {hint && <p className="mt-0.5 mb-3 text-muted-foreground">{hint}</p>}
    {!hint && <div className="mb-3" />}
    {children}
  </section>
);

const area =
  "field h-auto min-h-16 resize-none py-2 leading-relaxed [field-sizing:content]";

export default function ProfileEditor({ resume, prefs, welcome }: Props) {
  const master = useDoc(resume, async (r) => {
    const { error } = await actions.saveResume({ resume: r });
    if (!error) {
      // Job panels and search ideas depend on what is in the profile.
      queryClient.invalidateQueries({ queryKey: ["job"] });
      queryClient.invalidateQueries({ queryKey: ["suggestions"] });
    }
    return error?.message ?? null;
  });

  const [phase, setPhase] = useState<"welcome" | "editing">(
    welcome ? "welcome" : "editing",
  );
  const [imported, setImported] = useState(false);
  const [paste, setPaste] = useState(false);
  const [text, setText] = useState("");
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const importing = useRunning("import");

  // A finished import is applied as an undoable edit (the server has already saved it).
  // biome-ignore lint/correctness/useExhaustiveDependencies: subscribe once; `master.edit` is stable
  useEffect(
    () =>
      onGenerated<{ kind: "import"; resume: Resume }>("import", (data) => {
        master.edit("import", (draft) =>
          Object.assign(draft, mergeImport(draft, data.resume)),
        );
        setImported(true);
        setPhase("editing");
      }),
    [],
  );

  const readFile = (file: File) => {
    if (file.type !== "application/pdf") {
      toast.error("Choose a PDF.");
      return;
    }
    startImport({ file });
  };

  const readText = () => {
    startImport({ text });
    setPaste(false);
  };

  const { doc } = master;
  const progress = completeness(doc);

  const jumpTo = (id: string) => {
    if (id === "contact") {
      const key = doc.basics.name ? "basics.email" : "basics.name";
      document.querySelector<HTMLElement>(`[data-fk="${key}"]`)?.focus();
      return;
    }
    const chip = {
      work: "Experience",
      projects: "Projects",
      skills: "Skills",
      summary: "Summary",
    }[id];
    [...document.querySelectorAll<HTMLButtonElement>(".rs-sections button")]
      .find((b) => b.textContent?.includes(chip ?? "—"))
      ?.click();
  };

  const fileInput = (
    <input
      ref={input}
      type="file"
      accept="application/pdf"
      hidden
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) {
          readFile(file);
        }
      }}
    />
  );

  if (phase === "welcome") {
    return (
      <div className="max-w-2xl [animation:rise_0.4s_backwards]">
        {fileInput}

        <button
          type="button"
          disabled={importing}
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files[0];
            if (file) {
              readFile(file);
            }
          }}
          className={cn(
            "group flex w-full flex-col items-center gap-3 rounded-xl border-2 border-dashed border-input bg-card px-6 py-14 text-center transition-all duration-200",
            dragging
              ? "scale-[1.01] border-primary bg-[color-mix(in_srgb,var(--primary)_6%,var(--card))]"
              : "hover:border-primary/60 hover:bg-accent/40",
          )}
        >
          {importing ? (
            <>
              <Loader2 className="size-7 animate-spin text-primary" />
              <span className="font-display text-2xl font-semibold tracking-[-0.01em]">
                Reading your resume
              </span>
              <span className="text-muted-foreground">
                You can keep browsing
              </span>
            </>
          ) : (
            <>
              <FileUp className="size-7 text-muted-foreground transition-transform duration-300 group-hover:-translate-y-1 group-hover:text-primary" />
              <span className="font-display text-2xl font-semibold tracking-[-0.01em]">
                Drop your resume
              </span>
              <span className="text-muted-foreground">
                PDF, or click to choose
              </span>
            </>
          )}
        </button>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            disabled={importing}
            onClick={() => setPaste((p) => !p)}
            aria-expanded={paste}
          >
            <ClipboardPaste /> Paste text
          </Button>
          <Button
            variant="ghost"
            disabled={importing}
            onClick={() => setPhase("editing")}
          >
            <PenLine /> Start blank
          </Button>
        </div>

        <p className="mt-6 text-xs text-muted-foreground">
          We read it once and never keep the file.
        </p>

        {paste && (
          <div className="mt-4 grid gap-2 [animation:rise_0.25s_backwards]">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste your resume or LinkedIn text"
              aria-label="Resume text"
              className={cn(area, "min-h-40")}
            />
            <Button
              disabled={text.trim().length < 50 || importing}
              onClick={readText}
              className="w-fit"
            >
              <Sparkles /> Fill it in
            </Button>
          </div>
        )}
      </div>
    );
  }

  const done = progress.done;
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
      {fileInput}
      <div className="min-w-0 [animation:rise_0.4s_backwards]">
        <div className="sticky top-12 z-10 -mx-1 mb-3 flex items-center gap-1 bg-background px-1 py-1.5">
          <UndoRedo {...master} />
          <SaveBadge
            status={master.status}
            error={master.error}
            retry={master.retry}
          />
        </div>
        <ResumeSheet
          resume={doc}
          edit={master.edit}
          mode="flow"
          paper={prefs.paper}
        />
      </div>

      <aside className="grid content-start gap-4 lg:sticky lg:top-24 lg:self-start">
        {imported && (
          <div className="relative rounded-xl bg-[var(--callout-green)] p-4 text-[var(--tag-green-fg)] [animation:pop_0.4s_backwards]">
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => setImported(false)}
              className="absolute top-2 right-2 rounded p-1 hover:bg-black/5"
            >
              <X className="size-4" />
            </button>
            <p className="font-display text-lg font-semibold">Check it over</p>
            <p className="mt-1">Click any line to fix it.</p>
          </div>
        )}

        <Panel title="Progress">
          <div className="mb-3 flex items-center gap-3">
            <div
              className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuenow={done}
              aria-valuemin={0}
              aria-valuemax={progress.steps.length}
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out"
                style={{ width: `${(done / progress.steps.length) * 100}%` }}
              />
            </div>
            <span className="text-xs text-muted-foreground tabular-nums">
              {done}/{progress.steps.length}
            </span>
          </div>
          {done === progress.steps.length ? (
            <p className="flex items-center gap-2 text-muted-foreground [animation:fade_0.3s_backwards]">
              <Check
                className="size-4 text-primary"
                strokeWidth={3}
                aria-hidden="true"
              />
              Complete
            </p>
          ) : (
            <ul className="grid gap-1">
              {progress.steps
                .filter((s) => !s.done)
                .map((s) => (
                  <li key={s.id} className="[animation:fade_0.3s_backwards]">
                    <button
                      type="button"
                      onClick={() => jumpTo(s.id)}
                      className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-accent"
                    >
                      <span className="flex size-5 items-center justify-center rounded-full border">
                        <Plus className="size-3 text-muted-foreground" />
                      </span>
                      {s.label}
                    </button>
                  </li>
                ))}
            </ul>
          )}
          <a
            href="/"
            className={cn(
              buttonVariants({
                size: "lg",
                variant: done >= 3 ? "default" : "outline",
              }),
              "mt-4 w-full",
            )}
          >
            Find jobs <ArrowRight />
          </a>
        </Panel>

        <Panel title="Summaries">
          <div className="grid gap-2">
            {doc.summaries.map((s, i) => (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: plain strings have no id
                key={i}
                className="group relative [animation:pop_0.25s_backwards]"
              >
                <textarea
                  value={s}
                  onChange={(e) =>
                    master.edit(
                      `summaries.${i}`,
                      (d) => (d.summaries[i] = e.target.value),
                    )
                  }
                  aria-label={`Summary ${i + 1}`}
                  placeholder="Two or three lines about you"
                  className={cn(area, "pr-8")}
                />
                <button
                  type="button"
                  aria-label="Remove this version"
                  onClick={() =>
                    master.edit(`summaries-del:${Date.now()}`, (d) =>
                      d.summaries.splice(i, 1),
                    )
                  }
                  className="absolute top-1.5 right-1.5 rounded p-1 text-muted-foreground opacity-0 transition-colors group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-[var(--callout-red)] hover:text-destructive [@media(pointer:coarse)]:opacity-100"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              onClick={() =>
                master.edit(`summaries-add:${Date.now()}`, (d) =>
                  d.summaries.push(""),
                )
              }
            >
              <Plus /> Add summary
            </Button>
          </div>
        </Panel>

        <Panel title="Private notes">
          <textarea
            value={doc.notes}
            onChange={(e) =>
              master.edit("notes", (d) => (d.notes = e.target.value))
            }
            aria-label="Private notes"
            placeholder="Work authorization, deal-breakers…"
            className={area}
          />
        </Panel>

        <details className="group rounded-xl border bg-card px-4 py-3">
          <summary className="cursor-pointer text-muted-foreground select-none">
            Replace from PDF
          </summary>
          <Button
            variant="outline"
            disabled={importing}
            onClick={() => input.current?.click()}
          >
            <FileUp /> Choose PDF
          </Button>
        </details>
      </aside>
    </div>
  );
}
