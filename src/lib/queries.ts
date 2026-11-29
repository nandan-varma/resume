import { actions } from "astro:actions";
import { queryOptions } from "@tanstack/react-query";

/** A failed lookup, and whether the job is really gone (as opposed to a busy or failing service that can be retried). */
export class JobError extends Error {
  constructor(
    message: string,
    readonly gone: boolean,
  ) {
    super(message);
  }
}

export const jobQuery = (id: string) =>
  queryOptions({
    queryKey: ["job", id],
    queryFn: async () => {
      const { data, error } = await actions.jobDetail({ id });
      if (error) {
        throw new JobError(error.message, error.code === "NOT_FOUND");
      }
      return data;
    },
    retry: (count, error) =>
      !(error instanceof JobError && error.gone) && count < 1,
  });

export const suggestionsQuery = queryOptions({
  queryKey: ["suggestions"],
  queryFn: async () => {
    const { data, error } = await actions.suggestedSearches({ refresh: false });
    if (error) {
      throw new Error(error.message);
    }
    return data;
  },
  staleTime: 5 * 60_000,
});

export const resumesQuery = queryOptions({
  queryKey: ["resumes"],
  queryFn: async () => {
    const { data, error } = await actions.listResumes();
    if (error) {
      throw new Error(error.message);
    }
    return data;
  },
  staleTime: 30_000,
});
