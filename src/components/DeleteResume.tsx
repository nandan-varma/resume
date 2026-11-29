import { actions } from "astro:actions";
import { navigate } from "astro:transitions/client";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { queryClient } from "@/lib/query";
import type { Status } from "@/lib/status";
import { Button } from "./ui/button";

export default function DeleteResume({
  id,
  talloId,
}: {
  id: string;
  talloId: string;
}) {
  const [confirming, setConfirming] = useState(false);

  const remove = async () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    const { error } = await actions.deleteApplication({ id });
    if (error) {
      toast.error(error.message);
      return;
    }
    // Every list and panel that showed this resume must stop offering it.
    queryClient.setQueryData<Record<string, Status>>(["made"], (old) => {
      const next = { ...old };
      delete next[talloId];
      return next;
    });
    queryClient.invalidateQueries({ queryKey: ["job"] });
    queryClient.invalidateQueries({ queryKey: ["resumes"] });
    navigate("/resumes");
  };

  return (
    <Button
      variant="destructive"
      size="sm"
      className="w-fit"
      onClick={remove}
      onBlur={() => setConfirming(false)}
    >
      <Trash2 /> {confirming ? "Click again" : "Delete"}
    </Button>
  );
}
