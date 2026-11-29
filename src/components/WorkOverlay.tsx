import { Check } from "lucide-react";
import { AnimatePresence, domAnimation, LazyMotion, m } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

export type Step = {
  label: string /** Seconds after the start when this step usually begins. */;
  at: number;
};

type Props = {
  /** Read out by screen readers; not shown. */
  title: string;
  steps: Step[];
  /** When the real work has finished: everything completes, then `onDone` runs. */
  done: boolean;
  onDone?: () => void;
};

/** Widths of the lines on the page that "writes itself" while you wait. */
const LINES = [
  44, 100, 94, 80, 0, 36, 98, 90, 72, 0, 32, 96, 84, 58, 0, 40, 90,
];

/**
 * The full-screen view for the slow, AI-powered steps. One page writes itself,
 * one line says what is happening now, and a thin bar shows roughly how far along
 * it is, so waiting never feels stuck and never feels busy.
 */
export default function WorkOverlay({ title, steps, done, onDone }: Props) {
  const [seconds, setSeconds] = useState(0);
  const dialog = useRef<HTMLDivElement>(null);

  // Take focus so the keyboard cannot reach the page underneath.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    return () => previous?.focus?.();
  }, []);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(
      () => setSeconds((Date.now() - started) / 1000),
      200,
    );
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (done) {
      const t = setTimeout(() => onDone?.(), 800);
      return () => clearTimeout(t);
    }
  }, [done, onDone]);

  // Eases toward 94% and never stalls visibly; jumps to 100% when the work ends.
  const progress = done ? 1 : 0.94 * (1 - Math.exp(-seconds / 28));
  const current = steps.reduce((n, s, i) => (seconds >= s.at ? i : n), 0);

  if (typeof document === "undefined") {
    return null;
  }
  return createPortal(
    <LazyMotion features={domAnimation}>
      <div
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-8 bg-background p-6 outline-none [animation:fade_0.25s_backwards]"
      >
        <div
          className={cn(
            "relative flex aspect-[8.5/11] w-44 flex-col gap-[6px] overflow-hidden rounded-md border bg-white p-4 shadow-[var(--shadow-pop)] transition-transform duration-700 sm:w-52",
            done && "scale-[1.04]",
          )}
          aria-hidden="true"
        >
          {LINES.map((w, i) =>
            w === 0 ? (
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed decorative list
              <span key={`gap-${i}`} className="h-1.5" />
            ) : (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed decorative list
                key={i}
                className="h-[4px] origin-left rounded-full"
                style={{
                  width: `${w}%`,
                  background: i === 0 ? "var(--primary)" : "#d9d5cb",
                  animation: done
                    ? undefined
                    : `write 2.4s cubic-bezier(0.5,0,0.2,1) ${i * 0.14}s infinite alternate`,
                }}
              />
            ),
          )}
          {done && (
            <span className="absolute inset-0 flex items-center justify-center bg-white/80 [animation:fade_0.3s_backwards]">
              <m.span
                className="flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground"
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 420, damping: 22 }}
              >
                <Check className="size-7" strokeWidth={3} />
              </m.span>
            </span>
          )}
        </div>

        <div className="grid w-full max-w-xs justify-items-center gap-4">
          <div className="grid h-9 items-center">
            <AnimatePresence mode="wait" initial={false}>
              <m.p
                key={done ? "done" : current}
                role="status"
                className="font-display text-2xl font-semibold tracking-[-0.01em]"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22, ease: [0.2, 0.7, 0.2, 1] }}
              >
                {done ? "Done" : steps[current].label}
              </m.p>
            </AnimatePresence>
          </div>
          <div
            className="h-1 w-full overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label={title}
            aria-valuenow={Math.round(progress * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        </div>
      </div>
    </LazyMotion>,
    document.body,
  );
}

export const TAILOR_STEPS: Step[] = [
  { label: "Reading the job", at: 0 },
  { label: "Matching your experience", at: 5 },
  { label: "Picking your best work", at: 13 },
  { label: "Fitting the page", at: 24 },
  { label: "Writing your letter", at: 34 },
];

export const LETTER_STEPS: Step[] = [
  { label: "Reading the job", at: 0 },
  { label: "Writing your letter", at: 3 },
  { label: "Checking the facts", at: 12 },
];

export const IMPORT_STEPS: Step[] = [
  { label: "Reading your resume", at: 0 },
  { label: "Finding your experience", at: 4 },
  { label: "Organizing sections", at: 10 },
];
