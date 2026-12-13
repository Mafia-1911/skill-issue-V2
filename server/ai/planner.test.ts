import { afterEach, describe, expect, it } from "vitest";
import { generateWeeklyPlan, sanitizeBreakdown, sanitizePlan } from "./planner.ts";
import { AiError, setAiProvider, type AiProvider } from "./provider.ts";

const GOAL = "11111111-1111-4111-8111-111111111111";

describe("sanitizeBreakdown", () => {
  it("drops skills the user already has (case-insensitive) and coerces priority", () => {
    const out = sanitizeBreakdown(
      { skills: [{ title: "TypeScript", priority: "2" }, { title: "Testing", priority: 99 }, { title: "testing" }] },
      ["typescript"],
    );
    expect(out).toEqual([{ title: "Testing", description: null, priority: 3 }]);
  });

  it("rejects output without a skills array", () => {
    expect(sanitizeBreakdown({ goals: [] }, [])).toBeNull();
  });
});

describe("sanitizePlan", () => {
  const opts = { dates: ["2026-12-14", "2026-12-15"], skillIds: [GOAL], maxSession: 25 };

  it("drops out-of-range dates, clamps durations and unknown skill ids", () => {
    const plan = sanitizePlan(
      {
        summary: "",
        tasks: [
          { title: "Past task", date: "2026-12-10", durationMinutes: 30, skillGoalId: GOAL },
          { title: "Long", date: "2026-12-15", durationMinutes: 120, skillGoalId: "made-up" },
          { title: "Short", date: "2026-12-14", durationMinutes: 5, skillGoalId: GOAL },
        ],
      },
      opts,
    );
    expect(plan?.tasks).toEqual([
      { title: "Short", description: null, date: "2026-12-14", durationMinutes: 15, skillGoalId: GOAL },
      { title: "Long", description: null, date: "2026-12-15", durationMinutes: 25, skillGoalId: null },
    ]);
    expect(plan?.summary).toBeTruthy();
  });

  it("returns null when nothing usable is left", () => {
    expect(sanitizePlan({ tasks: [{ title: "x", date: "1999-01-01" }] }, opts)).toBeNull();
  });
});

describe("generateWeeklyPlan", () => {
  afterEach(() => setAiProvider(undefined));
  const input = {
    careerGoal: "Data engineer",
    skills: [{ id: GOAL, title: "SQL", priority: 1, progress: 0 }],
    dates: ["2026-12-14"],
    targetMinutes: 60,
    wellbeing: null,
  };

  it("retries once after a malformed response", async () => {
    let calls = 0;
    const provider: AiProvider = {
      name: "flaky",
      async generateJson() {
        calls++;
        if (calls === 1) throw new AiError(502, "malformed", true);
        return { summary: "ok", tasks: [{ title: "SQL joins", date: "2026-12-14", durationMinutes: 45, skillGoalId: GOAL }] };
      },
    };
    setAiProvider(provider);
    const plan = await generateWeeklyPlan(input);
    expect(calls).toBe(2);
    expect(plan.tasks[0].title).toBe("SQL joins");
  });

  it("does not retry rate limits", async () => {
    let calls = 0;
    setAiProvider({
      name: "limited",
      async generateJson() {
        calls++;
        throw new AiError(429, "slow down");
      },
    });
    await expect(generateWeeklyPlan(input)).rejects.toMatchObject({ status: 429 });
    expect(calls).toBe(1);
  });
});
