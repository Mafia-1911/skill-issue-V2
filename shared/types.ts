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

export type LearningSessionSource = "manual" | "task" | "translation" | "typing";

export interface LearningSession {
  id: string;
  source: LearningSessionSource;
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
  practice: { translation: TranslationStats; typing: TypingStats };
}

// ── Translation trainer ─────────────────────────────────────────────────────

export type TranslationStatus = "translating" | "reviewing" | "completed";
export type TranslationProviderId = "gemini" | "claude" | "openai" | "deepl" | "google";

export interface TranslationProviderInfo {
  id: TranslationProviderId;
  label: string;
  available: boolean;
}

export interface TranslationSegment {
  position: number;
  source: string;
  reference: string;
  /** What the learner wrote before seeing the reference; the score measures this. */
  attempt: string;
  /** The learner's corrected version, edited during review. */
  final: string;
  notes: string;
  score: number | null;
  attempted: boolean;
  reviewed: boolean;
}

export interface TranslationSummary {
  id: string;
  title: string;
  sourceLang: string;
  targetLang: string;
  provider: TranslationProviderId | null;
  status: TranslationStatus;
  score: number | null;
  segmentCount: number;
  attemptedCount: number;
  reviewedCount: number;
  notesCount: number;
  skillGoalId: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface TranslationSession extends TranslationSummary {
  activeSeconds: number;
  segments: TranslationSegment[];
}

export interface TranslationStats {
  completed: number;
  inProgress: number;
  sentences: number;
  averageScore: number | null;
  notes: number;
  trend: { date: string; score: number }[];
}

// ── Typing trainer ──────────────────────────────────────────────────────────

export type TypingKind = "text" | "vocab" | "code";
export type TypingOrigin = "paste" | "file" | "sample";

export interface TypingTextSummary {
  id: string;
  title: string;
  kind: TypingKind;
  language: string;
  origin: TypingOrigin;
  /** Length of the typing target (see shared/typing-target.ts); progress is an offset into it. */
  length: number;
  progress: number;
  runs: number;
  bestWpm: number | null;
  lastWpm: number | null;
  createdAt: string;
  lastPracticedAt: string | null;
}

export interface TypingText extends TypingTextSummary {
  content: string;
}

export interface TypingRun {
  id: string;
  textId: string | null;
  startOffset: number;
  endOffset: number;
  durationSeconds: number;
  timeLimit: number | null;
  typedChars: number;
  correctChars: number;
  errorCount: number;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  keyErrors: Record<string, number>;
  wpmSeries: number[];
  createdAt: string;
}

export interface TypingStats {
  runs: number;
  minutes: number;
  averageWpm: number | null;
  bestWpm: number | null;
  averageAccuracy: number | null;
  trend: { date: string; wpm: number; accuracy: number }[];
  topMissedKeys: { key: string; count: number }[];
}

export interface ApiErrorBody {
  error: string;
}
