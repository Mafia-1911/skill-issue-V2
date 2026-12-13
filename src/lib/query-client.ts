import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import type { MeResponse } from "@shared/types";
import { toast } from "sonner";
import { ApiError } from "./api";

export const authKey = ["auth", "me"] as const;

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: { silent?: boolean };
  }
}

// A 401 anywhere means the session ended (expired or signed out elsewhere):
// clear the cached user so the router sends them to /auth.
function onAuthError(err: unknown) {
  if (err instanceof ApiError && err.status === 401) {
    queryClient.setQueryData<MeResponse>(authKey, (old) => (old ? { ...old, user: null } : old));
  }
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: onAuthError }),
  mutationCache: new MutationCache({
    onError: (err, _vars, _result, mutation) => {
      onAuthError(err);
      if (!mutation.meta?.silent) toast.error(err.message || "Something went wrong");
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Don't retry client errors (401/404/400…); retry network/server errors once.
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 1,
    },
  },
});
