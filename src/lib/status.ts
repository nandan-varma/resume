/** The stages of an application, in the order a job search moves through them. */
export const STATUSES = [
  "ready",
  "applied",
  "interview",
  "offer",
  "closed",
] as const;

export type Status = (typeof STATUSES)[number];

export const STATUS: Record<
  Status,
  {
    label: string;
    hint: string;
    color: "gray" | "blue" | "purple" | "green" | "red";
  }
> = {
  ready: {
    label: "Not applied yet",
    hint: "The resume is ready; you have not sent it.",
    color: "gray",
  },
  applied: {
    label: "Applied",
    hint: "You sent it and are waiting to hear back.",
    color: "blue",
  },
  interview: {
    label: "Interviewing",
    hint: "They want to talk.",
    color: "purple",
  },
  offer: { label: "Offer", hint: "You have an offer.", color: "green" },
  closed: {
    label: "Closed",
    hint: "Rejected, withdrawn, or no longer open.",
    color: "red",
  },
};

export const isStatus = (value: unknown): value is Status =>
  typeof value === "string" && (STATUSES as readonly string[]).includes(value);
