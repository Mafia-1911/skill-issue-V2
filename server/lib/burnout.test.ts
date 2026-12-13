import { describe, expect, it } from "vitest";
import { burnoutLevel, burnoutScore, moodTrend } from "./burnout.ts";

const c = (mood: number, energy = 3, stress = 3) => ({ mood, energy, stress });

describe("burnout", () => {
  it("is null without check-ins", () => {
    expect(burnoutScore([])).toBeNull();
    expect(burnoutLevel(null)).toBeNull();
  });

  it("spans 0 (thriving) to 100 (burnt out)", () => {
    expect(burnoutScore([c(5, 5, 1)])).toBe(0);
    expect(burnoutScore([c(1, 1, 5)])).toBe(100);
    expect(burnoutLevel(25)).toBe("healthy");
    expect(burnoutLevel(26)).toBe("moderate");
    expect(burnoutLevel(76)).toBe("high");
  });

  it("needs four samples before reporting a trend", () => {
    // A single check-in used to be reported as "improving" by the weekly-plan code.
    expect(moodTrend([c(5)])).toBe("stable");
    expect(moodTrend([c(5), c(5), c(2), c(2)])).toBe("improving"); // newest first
    expect(moodTrend([c(1), c(2), c(4), c(5)])).toBe("declining");
  });
});
