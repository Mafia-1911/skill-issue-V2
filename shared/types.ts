// API contract shared by the server (server/) and the web client (src/).
// Dates are "YYYY-MM-DD" strings; timestamps are ISO-8601 strings.

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  hasPassword: boolean;
  providers: string[]; // e.g. ["google"]
}

export interface MeResponse {
  user: AuthUser | null;
  providers: { google: boolean };
}

export interface Profile {
  fullName: string;
  careerGoal: string | null;
  availableHoursPerWeek: number;
}

export type GoalStatus = "active" | "completed" | "paused";

export interface SkillGoal {
  id: string;
  title: string;
  description: string | null;
  priority: number;
  progress: number;
  status: GoalStatus;
  createdAt: string;
}

export interface LearningSession {
  id: string;
  title: string;
  durationMinutes: number;
  notes: string | null;
  loggedAt: string;
  taskId: string | null;
  skillGoalId: string | null;
  skillGoalTitle: string | null;
}

export type TaskStatus = "pending" | "completed" | "missed" | "rescheduled";

export interface DailyTask {
  id: string;
  weeklyPlanId: string | null;
  skillGoalId: string | null;
  skillGoalTitle: string | null;
  title: string;
  description: string | null;
  scheduledDate: string;
  durationMinutes: number;
  status: TaskStatus;
  completedAt: string | null;
  rescheduledTo: string | null;
}

export interface WeeklyPlan {
  id: string;
  weekStart: string;
  weekEnd: string;
  summary: string | null;
  plannedHours: number;
  completedHours: number;
}

export interface WeekView {
  today: string;
  weekStart: string;
  weekEnd: string;
  plan: WeeklyPlan | null;
  tasks: DailyTask[];
}

export interface MoodCheckin {
  id: string;
  mood: number;
  energy: number;
  stress: number;
  note: string | null;
  createdAt: string;
}

export type BurnoutLevel = "healthy" | "moderate" | "elevated" | "high";
export type BurnoutTrend = "improving" | "declining" | "stable";

export interface BurnoutSummary {
  score: number | null;
  level: BurnoutLevel | null;
  trend: BurnoutTrend;
  latest: MoodCheckin | null;
  checkedInToday: boolean;
}

export interface DashboardData {
  profile: Profile;
  stats: {
    activeGoals: number;
    todayCompleted: number;
    todayTotal: number;
    totalHours: number;
    streak: number;
  };
  week: { date: string; label: string; hours: number }[];
  todayTasks: DailyTask[];
  recentSessions: LearningSession[];
  burnout: BurnoutSummary;
}

export interface ApiErrorBody {
  error: string;
}
