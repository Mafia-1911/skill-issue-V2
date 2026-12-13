// The two "agent" functions behind the old ai-planner edge function. Model
// output is treated as untrusted input: validated, clamped and filtered
// before anything is written to the database.
import { z } from "zod";
import type { BurnoutLevel, BurnoutTrend } from "../../shared/types.ts";
import { weekdayName } from "../lib/dates.ts";
import { AiError, getAiProvider, type JsonRequest } from "./provider.ts";

async function generateValidated<T>(req: JsonRequest, parse: (raw: unknown) => T | null): Promise<T> {
  const provider = getAiProvider();
  for (let attempt = 1; ; attempt++) {
    try {
      const result = parse(await provider.generateJson(req));
      if (result !== null) return result;
      console.warn(`[ai] ${req.task}: response failed validation (attempt ${attempt})`);
    } catch (err) {
      // Only malformed output is worth retrying; rate limits and config errors are not.
      if (!(err instanceof AiError && err.retryable)) throw err;
    }
    if (attempt >= 2) throw new AiError(502, "The AI returned an unusable plan. Please try again.");
  }
}

// ── Skill breakdown ─────────────────────────────────────────────────────────

export interface SkillSuggestion {
  title: string;
  description: string | null;
  priority: number;
}

const breakdownSchema = z.object({
  skills: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(120),
        description: z.string().trim().max(500).nullish().catch(null),
        priority: z.coerce.number().int().min(1).max(5).catch(3),
      }),
    )
    .min(1),
});

export function sanitizeBreakdown(raw: unknown, existingTitles: string[]): SkillSuggestion[] | null {
  const parsed = breakdownSchema.safeParse(raw);
  if (!parsed.success) return null;
  const seen = new Set(existingTitles.map((t) => t.trim().toLowerCase()));
  const out: SkillSuggestion[] = [];
  for (const s of parsed.data.skills) {
    const key = s.title.toLowerCase();
    if (seen.has(key)) continue; // don't duplicate goals on repeated clicks
    seen.add(key);
    out.push({ title: s.title, description: s.description || null, priority: s.priority });
    if (out.length === 8) break;
  }
  return out;
}

export async function generateSkillBreakdown(input: {
  careerGoal: string;
  availableHours: number;
  existingTitles: string[];
}): Promise<SkillSuggestion[]> {
  const system = `You are a career skill-planning assistant. Break a career goal into 4-6 concrete, learnable skill areas.

Return ONLY a JSON object of the form:
{"skills": [{"title": string, "description": string, "priority": integer}]}

- title: short and specific (max ~8 words), e.g. "TypeScript & modern JavaScript"
- description: 1-2 sentences on what to learn and why it matters for the goal
- priority: 1-5, where 1 = learn first / most important
- Order skills from foundational to advanced.
- Do not repeat skills the learner already has listed.`;

  const prompt = `Career goal: ${input.careerGoal}
Available study time: ${input.availableHours} hours per week
Skills already on the learner's list: ${input.existingTitles.length ? input.existingTitles.join("; ") : "none"}`;

  return generateValidated({ task: "skill_breakdown", system, prompt, temperature: 0.6 }, (raw) =>
    sanitizeBreakdown(raw, input.existingTitles),
  );
}

// ── Weekly plan ─────────────────────────────────────────────────────────────

export interface PlanSkill {
  id: string;
  title: string;
  priority: number;
  progress: number;
}

export interface Wellbeing {
  score: number;
  level: BurnoutLevel;
  trend: BurnoutTrend;
  mood: number;
  energy: number;
  stress: number;
}

export interface PlannedTask {
  title: string;
  description: string | null;
  date: string;
  durationMinutes: number;
  skillGoalId: string | null;
}

export const MAX_SESSION_MINUTES: Record<BurnoutLevel, number> = {
  healthy: 60,
  moderate: 45,
  elevated: 25,
  high: 25,
};

const planSchema = z.object({
  summary: z.string().trim().max(600).catch(""),
  tasks: z.array(
    z.object({
      title: z.string().trim().min(1).max(160),
      description: z.string().trim().max(600).nullish().catch(null),
      date: z.string(),
      durationMinutes: z.coerce.number().catch(30),
      skillGoalId: z.string().nullish().catch(null),
    }),
  ),
});

export function sanitizePlan(
  raw: unknown,
  opts: { dates: string[]; skillIds: string[]; maxSession: number },
): { summary: string; tasks: PlannedTask[] } | null {
  const parsed = planSchema.safeParse(raw);
  if (!parsed.success) return null;
  const dates = new Set(opts.dates);
  const skills = new Set(opts.skillIds);
  const tasks = parsed.data.tasks
    .filter((t) => dates.has(t.date)) // drop past or out-of-week dates
    .slice(0, 35)
    .map((t) => ({
      title: t.title,
      description: t.description || null,
      date: t.date,
      durationMinutes: Math.round(Math.min(opts.maxSession, Math.max(15, t.durationMinutes || 30))),
      skillGoalId: t.skillGoalId && skills.has(t.skillGoalId) ? t.skillGoalId : null,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (tasks.length === 0) return null;
  return { summary: parsed.data.summary || "Your AI-generated study plan for this week.", tasks };
}

export async function generateWeeklyPlan(input: {
  careerGoal: string;
  skills: PlanSkill[];
  dates: string[];
  targetMinutes: number;
  wellbeing: Wellbeing | null;
}): Promise<{ summary: string; tasks: PlannedTask[] }> {
  const maxSession = MAX_SESSION_MINUTES[input.wellbeing?.level ?? "healthy"];

  const system = `You are an AI study scheduler that protects the learner's wellbeing. Build a study plan for the given dates only.

Return ONLY a JSON object of the form:
{"summary": string, "tasks": [{"title": string, "description": string, "date": "YYYY-MM-DD", "durationMinutes": integer, "skillGoalId": string | null}]}

Rules:
- "date" must be one of the provided dates. "skillGoalId" must be one of the provided skill ids (or null for breaks/reviews).
- Total planned time should be close to the target minutes. Each task lasts 15-${maxSession} minutes.
- Spread work evenly across the dates. Prefer weekdays; keep weekends light or free.
- Give more time to higher-priority (1 = highest) and lower-progress skills.
- Titles must be specific and actionable (e.g. "Build a REST endpoint with Express routing"), never generic.
- "summary" is 1-2 encouraging sentences describing the week's focus.

Wellbeing adjustments:
- Burnout "high": only light review and consolidation tasks, at least two rest days.
- Burnout "elevated": short sessions and at least one rest day.
- Mood 1-2: easy, confidence-building content.
- Energy 1-2: fewer, shorter sessions.
- Stress 4-5: add a short mindfulness or break task between heavier sessions.`;

  const w = input.wellbeing;
  const prompt = `Career goal: ${input.careerGoal}
Target total study time: ${input.targetMinutes} minutes

Dates to plan:
${input.dates.map((d) => `- ${d} (${weekdayName(d)})`).join("\n")}

Skills:
${input.skills.map((s) => `- id=${s.id} | ${s.title} | priority ${s.priority} | progress ${Math.round(s.progress)}%`).join("\n")}

Wellbeing (last 7 days): ${
    w
      ? `burnout ${w.level} (${w.score}/100), trend ${w.trend}; latest mood ${w.mood}/5, energy ${w.energy}/5, stress ${w.stress}/5`
      : "no check-ins; use a standard schedule"
  }`;

  return generateValidated({ task: "weekly_plan", system, prompt, temperature: 0.7 }, (raw) =>
    sanitizePlan(raw, { dates: input.dates, skillIds: input.skills.map((s) => s.id), maxSession }),
  );
}
