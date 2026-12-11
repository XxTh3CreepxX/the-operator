/** Timezone helpers built on Intl only (no dependency). Handles DST (CAL-004). */

export interface PlainDate {
  year: number;
  month: number; // 1-12
  day: number;
}

export interface LocalParts extends PlainDate {
  hour: number;
  minute: number;
  weekday: number; // 0 = Sunday
}

const dtfCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = dtfCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      weekday: "short",
    });
    dtfCache.set(timeZone, f);
  }
  return f;
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function localParts(instant: Date, timeZone: string): LocalParts & { second: number } {
  const parts = Object.fromEntries(
    formatter(timeZone)
      .formatToParts(instant)
      .map((p) => [p.type, p.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
    weekday: WEEKDAYS[parts.weekday ?? "Sun"] ?? 0,
  };
}

/** Offset of `timeZone` from UTC at `instant`, in milliseconds. */
function offsetMs(instant: number, timeZone: string): number {
  const p = localParts(new Date(instant), timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(instant / 1000) * 1000;
}

export interface ZonedResult {
  instant: Date;
  /** True when the wall-clock time does not exist (spring-forward gap) and was shifted. */
  shifted: boolean;
}

/** Converts a wall-clock time in `timeZone` to a UTC instant. */
export function zonedToUtc(
  date: PlainDate,
  hour: number,
  minute: number,
  timeZone: string,
): ZonedResult {
  const wall = Date.UTC(date.year, date.month - 1, date.day, hour, minute);
  let guess = wall - offsetMs(wall, timeZone);
  const second = wall - offsetMs(guess, timeZone);
  if (second !== guess) guess = second;
  const back = localParts(new Date(guess), timeZone);
  const shifted = back.hour !== hour || back.minute !== minute;
  return { instant: new Date(guess), shifted };
}

export function addDays(d: PlainDate, days: number): PlainDate {
  const t = new Date(Date.UTC(d.year, d.month - 1, d.day + days));
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() };
}

export function weekdayOf(d: PlainDate): number {
  return new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay();
}

export function compareDates(a: PlainDate, b: PlainDate): number {
  return Date.UTC(a.year, a.month - 1, a.day) - Date.UTC(b.year, b.month - 1, b.day);
}

export function isValidDate(d: PlainDate): boolean {
  const t = new Date(Date.UTC(d.year, d.month - 1, d.day));
  return t.getUTCFullYear() === d.year && t.getUTCMonth() === d.month - 1 && t.getUTCDate() === d.day;
}

export const pad2 = (n: number): string => String(n).padStart(2, "0");

export const isoDate = (d: PlainDate): string => `${d.year}-${pad2(d.month)}-${pad2(d.day)}`;
