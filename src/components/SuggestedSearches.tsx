import { actions } from "astro:actions";
import { useMutation, useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { suggestionsQuery } from "@/lib/queries";
import { Query, queryClient } from "@/lib/query";
import { suggestionUrl } from "@/lib/suggestions";
import { Button } from "./ui/button";

/** Search ideas drawn from your resume. */
export default function SuggestedSearches() {
  return (
    <Query>
      <Ideas />
    </Query>
  );
}

function Ideas() {
  const ideas = useQuery(suggestionsQuery);
  const refresh = useMutation({
    mutationFn: async () => {
      const { data, error } = await actions.suggestedSearches({
        refresh: true,
      });
      if (error) {
        throw new Error(error.message);
      }
      return data;
    },
    onSuccess: (data) =>
      queryClient.setQueryData(suggestionsQuery.queryKey, data),
    onError: (error) => toast.error(error.message),
  });

  const busy = ideas.isFetching || refresh.isPending;
  const searches = ideas.data ?? [];
  if (!busy && searches.length === 0) {
    return null;
  }

  return (
    <section aria-label="Suggested searches" className="mt-8">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="font-display text-xl font-semibold">Try</h2>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          disabled={busy}
          aria-label="New ideas"
          title="New ideas"
          onClick={() => refresh.mutate()}
        >
          <RefreshCw className={busy ? "animate-spin" : ""} />
        </Button>
      </div>
      <ul
        className={`grid gap-3 transition-opacity duration-300 sm:grid-cols-2 xl:grid-cols-3 ${busy && searches.length ? "opacity-50" : ""}`}
        aria-busy={busy}
      >
        {busy && searches.length === 0
          ? ["a", "b", "c"].map((k) => (
              <li key={k} className="skeleton h-20 rounded-xl" />
            ))
          : searches.map((s, i) => (
              <li
                key={s.label}
                className="stagger"
                style={{ "--i": i } as React.CSSProperties}
              >
                <a
                  href={suggestionUrl(s)}
                  title={s.why}
                  className="lift flex h-full flex-col gap-1 rounded-xl border bg-card p-4 outline-none focus-visible:ring-[3px] focus-visible:ring-primary/30"
                >
                  <span className="font-medium">{s.label}</span>
                  <span className="text-muted-foreground">
                    {[
                      ...s.titles.filter(
                        (t) => t.toLowerCase() !== s.label.toLowerCase(),
                      ),
                      ...(s.remote ? ["remote"] : []),
                    ].join(" · ")}
                  </span>
                </a>
              </li>
            ))}
      </ul>
    </section>
  );
}
