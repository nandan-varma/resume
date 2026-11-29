import { actions } from "astro:actions";
import { ChevronsUpDown } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";
import { refreshIfOn } from "@/lib/generate";
import { queryClient } from "@/lib/query";
import { STATUS, STATUSES, type Status } from "@/lib/status";

type Props = {
  id: string;
  /** The job this resume is for, so lists elsewhere can show the new stage. */
  talloId: string;
  status: Status;
  /** "pill" is the small coloured control on a card; "field" is a full-width form control with a label. */
  variant?: "pill" | "field";
};

/** Where an application stands. A real <select>, so it works with the keyboard and screen readers. */
export default function StatusSelect({
  id,
  talloId,
  status: initial,
  variant = "pill",
}: Props) {
  const [status, setStatus] = useState(initial);
  const name = useId();

  const change = async (next: Status) => {
    const before = status;
    setStatus(next);
    const { error } = await actions.setStatus({ id, status: next });
    if (error) {
      setStatus(before);
      toast.error(error.message);
      return;
    }
    queryClient.setQueryData<Record<string, Status>>(["made"], (old) => ({
      ...old,
      [talloId]: next,
    }));
    // The board's counts and filters are rendered by the server.
    refreshIfOn(/^\/resumes\/?$/);
  };

  const select = (
    <span
      className={cn(
        "relative inline-flex items-center",
        variant === "pill"
          ? `tag h-6 pr-1 [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:pl-3 tag-${STATUS[status].color}`
          : `h-9 w-full rounded-md border border-input bg-background px-2.5 shadow-[inset_0_1px_2px_rgba(15,15,15,0.06)] focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/25`,
      )}
    >
      {variant === "field" && (
        <span
          aria-hidden="true"
          className={cn(
            "mr-2 size-2 shrink-0 rounded-full",
            `tag-${STATUS[status].color}`,
          )}
          style={{ background: "currentColor" }}
        />
      )}
      <select
        id={name}
        value={status}
        onChange={(e) => change(e.target.value as Status)}
        title={STATUS[status].hint}
        className={cn(
          "min-w-0 flex-1 cursor-pointer appearance-none bg-transparent pr-5 font-medium outline-none",
          variant === "pill" ? "text-xs" : "text-sm",
        )}
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS[s].label}
          </option>
        ))}
      </select>
      <ChevronsUpDown
        aria-hidden="true"
        className="pointer-events-none absolute right-1.5 size-3 opacity-60"
      />
    </span>
  );

  if (variant === "pill") {
    return (
      <>
        <label htmlFor={name} className="sr-only">
          Application status
        </label>
        {select}
      </>
    );
  }
  return (
    <div className="grid gap-1">
      <label
        htmlFor={name}
        className="text-xs font-medium text-muted-foreground"
      >
        Application status
      </label>
      {select}
    </div>
  );
}
