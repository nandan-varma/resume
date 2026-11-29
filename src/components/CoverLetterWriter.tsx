import { Loader2, Mail, PenLine } from "lucide-react";
import { useState } from "react";
import { startLetter, useRunning } from "@/lib/generate";
import { Button } from "./ui/button";

type Props = {
  id: string;
  /** Shown on the toast, e.g. the role and company. */
  title: string;
  /** A letter already exists: asking again replaces it, so confirm first. */
  hasLetter: boolean;
};

/** Writes the cover letter in the background; the editor applies it when it arrives. */
export default function CoverLetterWriter({ id, title, hasLetter }: Props) {
  const [asking, setAsking] = useState(false);
  const busy = useRunning(`letter:${id}`);

  const run = () => {
    setAsking(false);
    startLetter({ id, title });
  };

  if (asking) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-callout p-2 pl-3 [animation:pop_0.2s_backwards]">
        <span>Replace letter?</span>
        <Button size="sm" onClick={run}>
          Replace
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
          Keep
        </Button>
      </div>
    );
  }

  const icon = busy ? (
    <Loader2 className="animate-spin" />
  ) : hasLetter ? (
    <PenLine />
  ) : (
    <Mail />
  );
  return hasLetter ? (
    <Button
      variant="ghost"
      size="sm"
      disabled={busy}
      onClick={() => setAsking(true)}
    >
      {icon} {busy ? "Writing…" : "Rewrite"}
    </Button>
  ) : (
    <Button size="lg" disabled={busy} onClick={run}>
      {icon} {busy ? "Writing…" : "Write letter"}
    </Button>
  );
}
