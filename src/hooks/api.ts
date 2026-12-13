import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type {
  BurnoutSummary,
  DashboardData,
  GoalStatus,
  LearningSession,
  Profile,
  SkillGoal,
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
