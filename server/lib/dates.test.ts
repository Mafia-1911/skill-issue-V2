import { describe, expect, it } from "vitest";
import { addDays, isValidDate, localDate, mondayOf, resolveTimeZone, weekOf } from "./dates.ts";

describe("dates", () => {
  it("uses the user's calendar day, not the UTC one", () => {
    // 20:30 UTC on Sunday 13 Dec is already Monday 14 Dec in Dhaka (UTC+6).
    const instant = new Date("2026-12-13T20:30:00Z");
    expect(localDate("UTC", instant)).toBe("2026-12-13");
    expect(localDate("Asia/Dhaka", instant)).toBe("2026-12-14");
    expect(localDate("America/Los_Angeles", instant)).toBe("2026-12-13");
  });

  it("puts Sunday in the week that started the previous Monday", () => {
    expect(mondayOf("2026-12-13")).toBe("2026-12-07"); // Sunday
    expect(mondayOf("2026-12-14")).toBe("2026-12-14"); // Monday
    expect(mondayOf("2026-12-19")).toBe("2026-12-14"); // Saturday
  });

  it("builds a Monday–Sunday week across month and year boundaries", () => {
    const w = weekOf("2026-12-31");
    expect(w.weekStart).toBe("2026-12-28");
    expect(w.weekEnd).toBe("2027-01-03");
    expect(w.dates).toHaveLength(7);
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("validates dates and time zones", () => {
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("2026-12-14")).toBe(true);
    expect(resolveTimeZone("Not/AZone")).toBe("UTC");
    expect(resolveTimeZone(undefined)).toBe("UTC");
    expect(resolveTimeZone("Asia/Dhaka")).toBe("Asia/Dhaka");
  });
});
