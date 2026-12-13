import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AuthUser, MeResponse } from "@shared/types";
import { api } from "@/lib/api";
import { authKey } from "@/lib/query-client";

/**
 * Session state comes from GET /api/auth/me (an HttpOnly cookie the JS never
 * sees), cached in React Query, so there is no auth context provider to wire.
 */
export function useAuth() {
  const qc = useQueryClient();
  const me = useQuery({
    queryKey: authKey,
    queryFn: () => api<MeResponse>("/auth/me"),
    staleTime: 5 * 60_000,
  });

  const setUser = (user: AuthUser | null) =>
    qc.setQueryData<MeResponse>(authKey, (old) => ({ providers: old?.providers ?? { google: false }, user }));

  const signIn = useMutation({
    mutationFn: (body: { email: string; password: string }) =>
      api<{ user: AuthUser }>("/auth/login", { body }),
    onSuccess: ({ user }) => setUser(user),
    meta: { silent: true }, // the form shows the error inline
  });

  const signUp = useMutation({
    mutationFn: (body: { email: string; password: string; fullName: string }) =>
      api<{ user: AuthUser }>("/auth/signup", { body }),
    onSuccess: ({ user }) => setUser(user),
    meta: { silent: true },
  });

  const signOut = useMutation({
    mutationFn: () => api<void>("/auth/logout", { method: "POST" }),
    onSettled: () => {
      // Drop every cached query so the next user never sees this user's data.
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== authKey[0] });
      setUser(null);
    },
  });

  return {
    user: me.data?.user ?? null,
    googleEnabled: me.data?.providers.google ?? false,
    loading: me.isPending,
    error: me.error,
    signIn,
    signUp,
    signOut,
    /** Full-page redirect into the server-side Google OAuth flow. */
    continueWithGoogle: (mode: "login" | "link" = "login") =>
      window.location.assign(`/api/auth/google${mode === "link" ? "?mode=link" : ""}`),
  };
}
