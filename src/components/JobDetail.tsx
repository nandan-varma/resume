import { ArrowRight, Check, ExternalLink, Minus } from "lucide-react";
import { shortDate } from "@/lib/ago";
import { cn } from "@/lib/cn";
import type { JobDetail as Data } from "@/lib/job-detail";
import TailorButton from "./TailorButton";
import CompanyAvatar from "./ui/CompanyAvatar";
import { buttonVariants } from "./ui/variants";

const modeTag = {
  remote: "tag-green",
  hybrid: "tag-blue",
  onsite: "tag-gray",
} as const;

/** One job: what it is, how you line up, and the one thing to do next. */
export default function JobDetail({
  data,
  heading = "h1",
}: {
  data: Data;
  heading?: "h1" | "h2";
}) {
  const { job, state, resumeId, skills } = data;
  const H = heading;
  const here = encodeURIComponent(`/jobs/${job.id}`);
  const facts = [job.location, job.pay, job.employmentType].filter(Boolean);

  return (
    <article className="[animation:rise_0.3s_backwards]">
      <div className="flex items-start gap-3">
        <CompanyAvatar name={job.company} className="mt-1 size-11 text-base" />
        <div className="min-w-0">
          <H
            className={cn(
              "page-title",
              heading === "h2" ? "sm:text-[1.75rem]" : "sm:text-[2rem]",
            )}
          >
            {job.title}
          </H>
          <p className="mt-1 text-base text-muted-foreground">{job.company}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-muted-foreground">
        {job.workMode && (
          <span className={cn("tag capitalize", modeTag[job.workMode])}>
            {job.workMode}
          </span>
        )}
        {facts.map((f, i) => (
          <span key={String(f)} className="flex items-center gap-2">
            {(i > 0 || job.workMode) && <span aria-hidden="true">·</span>}
            {f}
          </span>
        ))}
        {job.postedAt && (
          <span
            className="flex items-center gap-2"
            title={job.checked ? `Checked ${job.checked}` : undefined}
          >
            <span aria-hidden="true">·</span>
            {shortDate(job.postedAt)}
          </span>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-stretch gap-2 max-md:sticky max-md:bottom-[calc(4.25rem+env(safe-area-inset-bottom))] max-md:z-20 max-md:-mx-4 max-md:border-t max-md:bg-background/95 max-md:px-4 max-md:py-3 max-md:backdrop-blur">
        {state === "signed-out" && (
          <a
            href={`/login?next=${here}`}
            className={buttonVariants({ size: "lg" })}
          >
            Sign in
          </a>
        )}
        {state === "needs-profile" && (
          <a href="/profile" className={buttonVariants({ size: "lg" })}>
            Add your resume first <ArrowRight />
          </a>
        )}
        {state === "ready" && resumeId && (
          <>
            <a
              href={`/resumes/${resumeId}`}
              className={buttonVariants({ size: "lg" })}
            >
              Open resume <ArrowRight />
            </a>
            <TailorButton
              talloId={job.id}
              title={job.title}
              company={job.company}
              variant="outline"
              label="New version"
              confirm
            />
          </>
        )}
        {state === "ready" && !resumeId && (
          <TailorButton
            talloId={job.id}
            title={job.title}
            company={job.company}
          />
        )}
        {job.applyUrl && (
          <a
            href={job.applyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            Apply <ExternalLink />
          </a>
        )}
      </div>

      {skills && skills.total > 0 && (
        <section className="mt-6 max-w-2xl" aria-label="Skills match">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-display text-lg font-semibold">Skills</h3>
            <span className="text-muted-foreground tabular-nums">
              {skills.covered}/{skills.total}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full origin-left rounded-full bg-primary [animation:write_0.8s_cubic-bezier(0.2,0.7,0.2,1)_both]"
              style={{ width: `${(skills.covered / skills.total) * 100}%` }}
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {skills.have.map((s) => (
              <span key={s} className="tag tag-green gap-1">
                <Check className="size-3" strokeWidth={3} />
                {s}
              </span>
            ))}
            {skills.missing.map((s) => (
              <span
                key={s}
                className="tag tag-yellow gap-1"
                title="Not on your profile"
              >
                <Minus className="size-3" strokeWidth={3} />
                {s}
              </span>
            ))}
          </div>
        </section>
      )}

      {job.elsewhere.length > 0 && (
        <section className="mt-6 max-w-2xl" aria-label="Other locations">
          <h3 className="font-display text-lg font-semibold">Also in</h3>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {job.elsewhere.map((v) => (
              <li key={v.id}>
                <a
                  href={`/jobs/${v.id}`}
                  className="tag tag-gray transition-colors hover:bg-accent"
                >
                  {v.location}
                  {v.workMode && ` · ${v.workMode}`}
                  {v.count > 1 && ` (${v.count})`}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-8 max-w-[68ch] text-[0.9375rem] leading-[1.7] whitespace-pre-wrap">
        {job.description
          .replace(/^\s*description\s*\n/i, "")
          .replace(/\n{3,}/g, "\n\n")}
      </div>
    </article>
  );
}

export function JobDetailSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading"
      className="grid gap-3"
    >
      <div className="flex items-start gap-3">
        <div className="skeleton size-11 shrink-0 rounded-lg" />
        <div className="grid flex-1 gap-2">
          <div className="skeleton h-8 w-3/4" />
          <div className="skeleton h-5 w-1/4" />
        </div>
      </div>
      <div className="skeleton mt-1 h-4 w-1/2" />
      <div className="skeleton mt-3 h-11 w-56 rounded-md" />
      <div className="skeleton mt-6 h-5 w-24" />
      <div className="skeleton h-1.5 w-full max-w-2xl" />
      <div className="mt-6 grid gap-2.5">
        {[100, 96, 100, 88, 94, 70].map((w, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed decorative list
            key={i}
            className="skeleton h-3.5 max-w-[68ch]"
            style={{ width: `${w}%` }}
          />
        ))}
      </div>
    </div>
  );
}
