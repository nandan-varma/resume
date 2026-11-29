import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { shortDate } from "@/lib/ago";
import { cn } from "@/lib/cn";
import { jobQuery } from "@/lib/queries";
import { Query, queryClient } from "@/lib/query";
import { STATUS, type Status } from "@/lib/status";
import JobDetail, { JobDetailSkeleton } from "./JobDetail";
import CompanyAvatar from "./ui/CompanyAvatar";

type Row = {
  id: string;
  title: string;
  company: string;
  location: string | null;
  workMode: "remote" | "hybrid" | "onsite" | null;
  pay: string | null;
  postedAt: string | null;
  employmentType: string | null;
  locations: number;
};

type Props = {
  jobs: Row[];
  /** Jobs that already have a resume, and the stage each is at. */
  made: Record<string, Status>;
  next?: string;
  capped: boolean;
};

const modeTag = {
  remote: "tag-green",
  hybrid: "tag-blue",
  onsite: "tag-gray",
} as const;
const WIDE = "(min-width: 1024px)";

/**
 * The search results. On a wide screen the list sits beside the job, so you can
 * scan without losing your place; on a phone each row opens the job page. Pointing
 * at a row loads its job ahead of the click.
 */
export default function ResultsBrowser(props: Props) {
  return (
    <Query>
      <Results {...props} />
    </Query>
  );
}

function Results({ jobs, made: initialMade, next, capped }: Props) {
  const [wide, setWide] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const pane = useRef<HTMLDivElement>(null);

  // Which jobs have a resume, kept in the shared cache so a finished generation updates the badges at once.
  useEffect(() => {
    queryClient.setQueryData<Record<string, Status>>(["made"], (old) => ({
      ...old,
      ...initialMade,
    }));
  }, [initialMade]);
  const { data: made = initialMade } = useQuery<Record<string, Status>>({
    queryKey: ["made"],
    queryFn: () => initialMade,
    initialData: initialMade,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const hover = useRef<number>(0);

  useEffect(() => {
    const query = matchMedia(WIDE);
    const update = () => setWide(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  // Start with the job from the address, else the first result.
  useEffect(() => {
    if (wide && !selected && jobs.length > 0) {
      const wanted = new URL(location.href).searchParams.get("job");
      setSelected(jobs.find((j) => j.id === wanted)?.id ?? jobs[0].id);
    }
  }, [wide, selected, jobs]);

  const detail = useQuery({
    ...jobQuery(selected ?? ""),
    enabled: wide && selected !== null,
  });

  useEffect(() => {
    if (wide && selected) {
      pane.current?.scrollTo({ top: 0 });
      const url = new URL(location.href);
      url.searchParams.set("job", selected);
      history.replaceState(history.state, "", url);
    }
  }, [wide, selected]);

  if (jobs.length === 0) {
    return (
      <div className="mt-12 [animation:rise_0.4s_backwards]">
        <p className="font-display text-2xl font-semibold">No jobs</p>
        <p className="mt-1 text-muted-foreground">Try fewer words.</p>
      </div>
    );
  }

  const prefetch = (id: string) => {
    if (!wide) {
      return;
    }
    clearTimeout(hover.current);
    hover.current = window.setTimeout(
      () => queryClient.prefetchQuery(jobQuery(id)),
      120,
    );
  };

  const error = detail.error as (Error & { gone?: boolean }) | null;

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-8">
      <div>
        <ul
          className="grid grid-cols-[minmax(0,1fr)] gap-1.5"
          aria-label="Results"
        >
          {jobs.map((job, i) => (
            <li
              key={job.id}
              className="stagger min-w-0"
              style={{ "--i": Math.min(i, 10) } as React.CSSProperties}
            >
              <a
                href={`/jobs/${job.id}`}
                aria-current={wide && selected === job.id ? "true" : undefined}
                onPointerEnter={() => prefetch(job.id)}
                onPointerLeave={() => clearTimeout(hover.current)}
                onFocus={() => prefetch(job.id)}
                onClick={(e) => {
                  if (wide && !(e.metaKey || e.ctrlKey || e.shiftKey)) {
                    e.preventDefault();
                    setSelected(job.id);
                  }
                }}
                className={cn(
                  "lift flex gap-3 rounded-lg border bg-card px-3.5 py-3 outline-none focus-visible:ring-[3px] focus-visible:ring-primary/30",
                  wide &&
                    selected === job.id &&
                    "border-primary/60 bg-[color-mix(in_srgb,var(--primary)_7%,var(--card))]",
                )}
              >
                <CompanyAvatar name={job.company} className="mt-0.5" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0 font-medium">{job.title}</span>
                    {made[job.id] && (
                      <span
                        className={cn(
                          "tag shrink-0 gap-1",
                          `tag-${made[job.id] === "ready" ? "green" : STATUS[made[job.id]].color}`,
                        )}
                      >
                        <Check className="size-3" strokeWidth={3} />
                        {made[job.id] === "ready"
                          ? "Resume"
                          : STATUS[made[job.id]].label}
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-muted-foreground">
                    {job.company}
                    {job.employmentType && ` · ${job.employmentType}`}
                  </span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
                    {job.workMode && (
                      <span
                        className={cn("tag capitalize", modeTag[job.workMode])}
                      >
                        {job.workMode}
                      </span>
                    )}
                    {job.location && (
                      <span className="truncate">
                        {job.location}
                        {job.locations > 1 && ` +${job.locations - 1}`}
                      </span>
                    )}
                    {job.pay && (
                      <span className="truncate font-medium text-foreground/80">
                        {job.pay}
                      </span>
                    )}
                    {job.postedAt && (
                      <span className="ml-auto text-xs tabular-nums">
                        {shortDate(job.postedAt)}
                      </span>
                    )}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
        {(next || capped) && (
          <p className="mt-5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {next && (
              <a
                href={next}
                className="inline-flex h-8 items-center rounded-md border px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent"
              >
                More
              </a>
            )}
            {capped && <span>First 300 shown</span>}
          </p>
        )}
      </div>

      {wide && (
        <div
          ref={pane}
          className="sticky top-16 hidden max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-xl border bg-card px-8 py-7 lg:block"
        >
          {error ? (
            <div className="grid justify-items-start gap-3">
              <p className="font-display text-xl font-semibold">
                {error.gone ? "No longer listed" : "Couldn't load this job"}
              </p>
              {!error.gone && (
                <button
                  type="button"
                  className="inline-flex h-8 items-center rounded-md border px-3 text-sm font-medium transition-colors hover:bg-accent"
                  onClick={() => detail.refetch()}
                >
                  Retry
                </button>
              )}
            </div>
          ) : detail.data && detail.data.job.id === selected ? (
            <JobDetail
              key={detail.data.job.id}
              data={detail.data}
              heading="h2"
            />
          ) : (
            <JobDetailSkeleton />
          )}
        </div>
      )}
    </div>
  );
}
