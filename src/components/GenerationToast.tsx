import { navigate } from "astro:transitions/client";
import { Check, FileUp, Mail, Sparkles, TriangleAlert, X } from "lucide-react";
import { AnimatePresence, domAnimation, LazyMotion, m } from "motion/react";
import { useEffect, useState } from "react";
import { dismissGeneration, type Kind, useGeneration } from "@/lib/generate";

const ICON: Record<Kind, typeof Sparkles> = {
  tailor: Sparkles,
  letter: Mail,
  import: FileUp,
};

/**
 * One generation, as a toast. While it runs: what it is, what it is doing now,
 * and a thin bar. When it finishes: the result and one button to open it.
 */
export default function GenerationToast({ id }: { id: string }) {
  const gen = useGeneration(id);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (gen?.phase !== "running") {
      return;
    }
    const tick = () => setSeconds((Date.now() - gen.startedAt) / 1000);
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [gen?.phase, gen?.startedAt]);

  if (!gen) {
    return null;
  }
  const Icon = ICON[gen.kind];
  const step = gen.steps.reduce((n, s, i) => (seconds >= s.at ? i : n), 0);
  // Eases toward 94% and never stalls visibly.
  const progress =
    gen.phase === "done" ? 1 : 0.94 * (1 - Math.exp(-seconds / 28));
  const failed = gen.phase === "error";
  const text =
    gen.phase === "running"
      ? gen.steps[step].label
      : (gen.message ?? (failed ? "Failed" : "Done"));

  return (
    <LazyMotion features={domAnimation}>
      <div
        role="status"
        className="grid w-[min(22rem,calc(100vw-2rem))] grid-cols-[minmax(0,1fr)] gap-2.5 overflow-hidden rounded-xl bg-popover p-3.5 text-popover-foreground shadow-[var(--shadow-pop)]"
      >
        <div className="flex items-start gap-3">
          <span
            className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ${
              failed
                ? "bg-[var(--callout-red)] text-[var(--destructive)]"
                : gen.phase === "done"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground"
            }`}
          >
            {failed ? (
              <TriangleAlert className="size-3.5" />
            ) : gen.phase === "done" ? (
              <m.span
                initial={{ scale: 0.4 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 420, damping: 20 }}
                className="flex"
              >
                <Check className="size-4" strokeWidth={3} />
              </m.span>
            ) : (
              <Icon className="size-3.5" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{gen.title}</p>
            <div className="grid h-5 items-center overflow-hidden text-muted-foreground">
              <AnimatePresence mode="wait" initial={false}>
                <m.p
                  key={gen.phase === "running" ? step : gen.phase}
                  className="truncate"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                >
                  {text}
                </m.p>
              </AnimatePresence>
            </div>
          </div>
          {gen.phase !== "running" && (
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => dismissGeneration(id)}
              className="-mr-1 flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        {gen.phase === "running" ? (
          <div
            className="h-1 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label={gen.title}
            aria-valuenow={Math.round(progress * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        ) : (
          <div className="flex gap-2">
            {failed ? (
              <button
                type="button"
                onClick={gen.retry}
                className="inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium transition-colors hover:bg-accent"
              >
                Retry
              </button>
            ) : (
              gen.href && (
                <button
                  type="button"
                  onClick={() => {
                    dismissGeneration(id);
                    navigate(gen.href as string);
                  }}
                  className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  Open
                </button>
              )
            )}
          </div>
        )}
      </div>
    </LazyMotion>
  );
}
