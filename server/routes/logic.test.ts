import { describe, expect, it } from "vitest";
import { targetMinutes } from "./ai.ts";
import { computeStreak } from "./dashboard.ts";

describe("computeStreak", () => {
  it("counts consecutive days ending today", () => {
    expect(computeStreak(["2026-12-14", "2026-12-13", "2026-12-12", "2026-12-10"], "2026-12-14")).toBe(3);
  });
  it("keeps yesterday's streak alive before today's first session", () => {
    expect(computeStreak(["2026-12-13", "2026-12-12"], "2026-12-14")).toBe(2);
  });
  it("is zero after a missed day", () => {
    expect(computeStreak(["2026-12-12"], "2026-12-14")).toBe(0);
  });
});

describe("targetMinutes", () => {
  const week = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"];
  it("plans the full weekly budget on Monday", () => {
    expect(targetMinutes(10, week, 1)).toBe(600);
  });
  it("only plans the remaining share later in the week", () => {
    expect(targetMinutes(10, week.slice(3), 1)).toBe(240); // Thu, Fri = 2 of 5 weekdays
  });
  it("scales down for burnout", () => {
    expect(targetMinutes(10, week, 0.6)).toBe(360);
  });
});
