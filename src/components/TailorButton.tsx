import { Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { startTailor, useRunning } from "@/lib/generate";
import { Button } from "./ui/button";

type Props = {
  talloId: string;
  title: string;
  company: string;
  label?: string;
  variant?: "default" | "outline";
  /** Writing again replaces what is saved, so ask first. */
  confirm?: boolean;
};

/** Starts a resume for this job in the background; the page stays usable and a toast reports it. */
export default function TailorButton({
  talloId,
  title,
  company,
  label = "Make resume",
  variant = "default",
  confirm = false,
}: Props) {
  const [asking, setAsking] = useState(false);
  const busy = useRunning(`tailor:${talloId}`);

  const run = () => {
    setAsking(false);
    startTailor({ talloId, title, company });
  };

  if (asking) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-callout p-2 pl-3 [animation:pop_0.2s_backwards]">
        <span>Replace your resume and edits?</span>
        <Button size="sm" onClick={run}>
          Replace
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
          Keep
        </Button>
      </div>
    );
  }

  return (
    <Button
      size="lg"
      variant={variant}
      disabled={busy}
      onClick={() => (confirm ? setAsking(true) : run())}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}{" "}
      {busy ? "Making…" : label}
    </Button>
  );
}
