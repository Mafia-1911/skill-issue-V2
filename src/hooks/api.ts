import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type {
  BurnoutSummary,
  DashboardData,
  GoalStatus,
  LearningSession,
  Profile,
  SkillGoal,
  TranslationProviderId,
  TranslationProviderInfo,
  TranslationSegment,
  TranslationSession,
  TranslationSummary,
  TypingKind,
  TypingOrigin,
  TypingRun,
  TypingStats,
  TypingText,
  TypingTextSummary,
  WeekView,
} from "@shared/types";
import { api } from "@/lib/api";
import { authKey } from "@/lib/query-client";

export const keys = {
  dashboard: ["dashboard"] as const,
  profile: ["profile"] as const,
  goals: ["goals"] as const,
  sessions: ["sessions"] as const,
  week: ["week"] as const,
  translations: ["translations"] as const,
  translation: (id: string) => ["translations", id] as const,
  providers: ["translation-providers"] as const,
  typingTexts: ["typing", "texts"] as const,
  typingText: (id: string) => ["typing", "texts", id] as const,
  typingStats: ["typing", "stats"] as const,
};

/** Most writes touch several views (dashboard, goals, week…); refresh all app data. */
const refreshAll = (qc: QueryClient) =>
  qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== authKey[0] });

// ── Reads ───────────────────────────────────────────────────────────────────

export const useDashboard = () => useQuery({ queryKey: keys.dashboard, queryFn: () => api<DashboardData>("/dashboard") });
export const useProfile = () => useQuery({ queryKey: keys.profile, queryFn: () => api<Profile>("/profile") });
export const useGoals = () => useQuery({ queryKey: keys.goals, queryFn: () => api<SkillGoal[]>("/goals") });
export const useSessions = () =>
  useQuery({ queryKey: keys.sessions, queryFn: () => api<LearningSession[]>("/sessions?limit=100") });
export const useWeek = () => useQuery({ queryKey: keys.week, queryFn: () => api<WeekView>("/plans/current") });

// ── Writes ──────────────────────────────────────────────────────────────────

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<Profile>) => api<Profile>("/profile", { method: "PATCH", body }),
    onSuccess: (profile) => {
      qc.setQueryData(keys.profile, profile);
      void refreshAll(qc);
      void qc.invalidateQueries({ queryKey: authKey }); // display name lives on the user too
    },
  });
}

export function useCreateGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { title: string; description?: string | null }) => api<SkillGoal>("/goals", { body }),
    onSuccess: () => refreshAll(qc),
  });
}

export function useUpdateGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; status?: GoalStatus }) =>
      api<SkillGoal>(`/goals/${id}`, { method: "PATCH", body }),
    onSuccess: () => refreshAll(qc),
  });
}

export function useDeleteGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/goals/${id}`, { method: "DELETE" }),
    onSuccess: () => refreshAll(qc),
  });
}

export function useLogSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { title: string; durationMinutes: number; notes?: string | null; skillGoalId?: string | null }) =>
      api<LearningSession>("/sessions", { body }),
    onSuccess: (session) => {
      qc.setQueryData<LearningSession[]>(keys.sessions, (old) => (old ? [session, ...old] : old));
      void refreshAll(qc);
    },
  });
}

export function useDeleteSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/sessions/${id}`, { method: "DELETE" }),
    // Optimistic: remove immediately, restore if the server says no.
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: keys.sessions });
      const previous = qc.getQueryData<LearningSession[]>(keys.sessions);
      qc.setQueryData<LearningSession[]>(keys.sessions, (old) => old?.filter((s) => s.id !== id));
      return { previous };
    },
    onError: (_err, _id, ctx) => qc.setQueryData(keys.sessions, ctx?.previous),
    onSettled: () => refreshAll(qc),
  });
}

export function useCompleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/tasks/${id}/complete`, { method: "POST" }),
    onSuccess: () => refreshAll(qc),
  });
}

export function useRescheduleTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<{ rescheduledTo: string }>(`/tasks/${id}/reschedule`, { method: "POST" }),
    onSuccess: () => refreshAll(qc),
  });
}

export function useMoodCheckin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { mood: number; energy: number; stress: number; note?: string | null }) =>
      api<BurnoutSummary>("/mood", { body }),
    onSuccess: () => refreshAll(qc),
  });
}

export function useSkillBreakdown() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { careerGoal: string; availableHoursPerWeek: number }) =>
      api<{ created: SkillGoal[] }>("/ai/skill-breakdown", { body }),
    onSuccess: () => refreshAll(qc),
  });
}

export function useGenerateWeeklyPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<WeekView>("/ai/weekly-plan", { method: "POST" }),
    onSuccess: (week) => {
      qc.setQueryData(keys.week, week);
      void refreshAll(qc);
    },
  });
}

// ── Translation trainer ─────────────────────────────────────────────────────

export const useTranslations = () =>
  useQuery({ queryKey: keys.translations, queryFn: () => api<TranslationSummary[]>("/translations") });
export const useTranslation = (id: string) =>
  useQuery({ queryKey: keys.translation(id), queryFn: () => api<TranslationSession>(`/translations/${id}`) });
export const useTranslationProviders = () =>
  useQuery({
    queryKey: keys.providers,
    queryFn: () => api<TranslationProviderInfo[]>("/translations/providers"),
    staleTime: 10 * 60 * 1000,
  });

export function useGenerateTranslation() {
  return useMutation({
    mutationFn: (body: { provider: TranslationProviderId; sourceLang: string; targetLang: string; sentences: string[] }) =>
      api<{ translations: string[] }>("/translations/generate", { body }),
  });
}

export function useCreateTranslation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      title?: string;
      sourceLang: string;
      targetLang: string;
      provider?: TranslationProviderId | null;
      skillGoalId?: string | null;
      segments: { source: string; reference: string }[];
    }) => api<TranslationSession>("/translations", { body }),
    onSuccess: (session) => {
      qc.setQueryData(keys.translation(session.id), session);
      void qc.invalidateQueries({ queryKey: keys.translations, exact: true });
    },
  });
}

export function useUpdateTranslation(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { title?: string; status?: "reviewing" | "completed"; attempts?: string[]; activeSeconds?: number }) =>
      api<TranslationSession>(`/translations/${id}`, { method: "PATCH", body }),
    onSuccess: (session, vars) => {
      qc.setQueryData(keys.translation(id), session);
      // Completing logs a learning session, which touches most views.
      if (vars.status === "completed") void refreshAll(qc);
      else void qc.invalidateQueries({ queryKey: keys.translations, exact: true });
    },
  });
}

export type SegmentPatch = Partial<Pick<TranslationSegment, "source" | "reference" | "attempt" | "final" | "notes" | "reviewed">> & {
  activeSeconds?: number;
};

/** Saves one sentence. Patches the cached session in place instead of refetching it. */
export function useSaveSegment(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ position, ...body }: SegmentPatch & { position: number }) =>
      api<TranslationSegment>(`/translations/${id}/segments/${position}`, { method: "PATCH", body }),
    onSuccess: (segment) => {
      qc.setQueryData<TranslationSession>(keys.translation(id), (old) =>
        old && {
          ...old,
          attemptedCount: old.segments.filter((s) => (s.position === segment.position ? segment.attempted : s.attempted)).length,
          segments: old.segments.map((s) => (s.position === segment.position ? segment : s)),
        },
      );
    },
  });
}

export function useDeleteTranslation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/translations/${id}`, { method: "DELETE" }),
    onSuccess: () => refreshAll(qc),
  });
}

// ── Typing trainer ──────────────────────────────────────────────────────────

export const useTypingTexts = () =>
  useQuery({ queryKey: keys.typingTexts, queryFn: () => api<TypingTextSummary[]>("/typing/texts") });
export const useTypingText = (id: string) =>
  useQuery({ queryKey: keys.typingText(id), queryFn: () => api<TypingText>(`/typing/texts/${id}`) });
export const useTypingStats = () =>
  useQuery({ queryKey: keys.typingStats, queryFn: () => api<TypingStats>("/typing/stats") });

export function useCreateTypingText() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { title: string; kind: TypingKind; language: string; origin: TypingOrigin; content: string }) =>
      api<TypingText>("/typing/texts", { body }),
    onSuccess: (text) => {
      qc.setQueryData(keys.typingText(text.id), text);
      void qc.invalidateQueries({ queryKey: keys.typingTexts, exact: true });
    },
  });
}

export function useUpdateTypingText(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { title?: string; progress?: number }) =>
      api<TypingText>(`/typing/texts/${id}`, { method: "PATCH", body }),
    onSuccess: (text) => {
      qc.setQueryData(keys.typingText(id), text);
      void qc.invalidateQueries({ queryKey: keys.typingTexts, exact: true });
    },
  });
}

export function useDeleteTypingText() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/typing/texts/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.typingTexts, exact: true }),
  });
}

export type TypingRunInput = Omit<TypingRun, "id" | "createdAt">;

export function useSaveTypingRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: TypingRunInput) => api<{ run: TypingRun; progress: number | null }>("/typing/runs", { body }),
    onSuccess: ({ progress }, vars) => {
      if (vars.textId && progress !== null) {
        qc.setQueryData<TypingText>(keys.typingText(vars.textId), (old) => old && { ...old, progress });
      }
      // Runs add practice time to today's learning session. The text itself (which
      // can be large) is patched above rather than refetched.
      for (const queryKey of [keys.dashboard, keys.sessions, keys.typingTexts, keys.typingStats, keys.goals]) {
        void qc.invalidateQueries({ queryKey, exact: true });
      }
    },
  });
}
