import { describe, expect, it } from "vitest";
import { dayBoundsUtc, formatDayIt, formatTime } from "../src/lib/day";

describe("dayBoundsUtc (Europe/Rome)", () => {
  it("winter day is 23:00Z to 23:00Z", () => {
    const { start, end } = dayBoundsUtc(new Date("2026-12-11T14:26:00Z"), "Europe/Rome");
    expect(start.toISOString()).toBe("2026-12-10T23:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-11T23:00:00.000Z");
  });

  it("the spring-forward day lasts 23 hours", () => {
    const { start, end } = dayBoundsUtc(new Date("2026-03-29T10:00:00Z"), "Europe/Rome");
    expect(start.toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(end.toISOString()).toBe("2026-03-29T22:00:00.000Z");
  });

  it("uses the local date, not the UTC date, just after local midnight", () => {
    const { start } = dayBoundsUtc(new Date("2026-12-11T23:30:00Z"), "Europe/Rome");
    expect(start.toISOString()).toBe("2026-12-11T23:00:00.000Z");
  });
});

describe("Italian formatting", () => {
  it("formats day and time", () => {
    expect(formatDayIt(new Date("2026-12-11T14:26:00Z"), "Europe/Rome")).toBe("Venerdì 11 dicembre");
    expect(formatTime("2026-12-12T14:30:00.000Z", "Europe/Rome")).toBe("15:30");
  });
});
