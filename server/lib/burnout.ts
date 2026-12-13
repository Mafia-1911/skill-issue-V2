import type { BurnoutLevel, BurnoutTrend } from "../../shared/types.ts";

export interface CheckinSample {
  mood: number;
  energy: number;
  stress: number;
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * Burnout risk 0–100 from recent check-ins (newest first).
 * Low mood and energy, and high stress, push the score up (weights 30/30/40).
 * Previously this was duplicated in BurnoutIndicator and WeeklyPlan with
 * slightly different trend maths; this is now the single source of truth.
 */
export function burnoutScore(checkins: CheckinSample[]): number | null {
  if (checkins.length === 0) return null;
  const mood = avg(checkins.map((c) => c.mood));
  const energy = avg(checkins.map((c) => c.energy));
  const stress = avg(checkins.map((c) => c.stress));
  const score = ((5 - mood) / 4) * 30 + ((5 - energy) / 4) * 30 + ((stress - 1) / 4) * 40;
  return Math.min(100, Math.max(0, Math.round(score)));
}

export function burnoutLevel(score: number | null): BurnoutLevel | null {
  if (score === null) return null;
  if (score <= 25) return "healthy";
  if (score <= 50) return "moderate";
  if (score <= 75) return "elevated";
  return "high";
}

/** Compare the newer half of check-ins with the older half (needs ≥ 4 samples). */
export function moodTrend(checkins: CheckinSample[]): BurnoutTrend {
  if (checkins.length < 4) return "stable";
  const mid = Math.floor(checkins.length / 2);
  const recent = avg(checkins.slice(0, mid).map((c) => c.mood));
  const older = avg(checkins.slice(mid).map((c) => c.mood));
  if (recent > older + 0.3) return "improving";
  if (recent < older - 0.3) return "declining";
  return "stable";
}

/** How much of the user's normal weekly load to schedule at each burnout level. */
export const LOAD_FACTOR: Record<BurnoutLevel, number> = {
  healthy: 1,
  moderate: 1,
  elevated: 0.8,
  high: 0.6,
};
