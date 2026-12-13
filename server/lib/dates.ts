// Calendar-date helpers. Dates are "YYYY-MM-DD" strings in the *user's* time
// zone (sent by the browser as X-Timezone). The old code used
// `toISOString().split("T")[0]`, which is the UTC date: in UTC+6 that is
// "yesterday" until 6am, so tasks landed on the wrong day.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function resolveTimeZone(tz: string | undefined | null): string {
  return tz && tz.length <= 64 && isValidTimeZone(tz) ? tz : "UTC";
}

/** Today's calendar date in `tz`. */
export function localDate(tz: string, at: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function isValidDate(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

function toUtc(s: string): Date {
  return new Date(`${s}T00:00:00Z`);
}

export function addDays(date: string, days: number): string {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday */
export function dayOfWeek(date: string): number {
  return toUtc(date).getUTCDay();
}

export function weekdayName(date: string): string {
  return WEEKDAYS[dayOfWeek(date)];
}

export function isWeekend(date: string): boolean {
  const d = dayOfWeek(date);
  return d === 0 || d === 6;
}

/** Monday of the ISO week containing `date` (Sunday belongs to the week that started 6 days earlier). */
export function mondayOf(date: string): string {
  return addDays(date, -((dayOfWeek(date) + 6) % 7));
}

/** The Monday→Sunday week containing `today`. */
export function weekOf(today: string): { weekStart: string; weekEnd: string; dates: string[] } {
  const weekStart = mondayOf(today);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  return { weekStart, weekEnd: dates[6], dates };
}
