import { describe, expect, it } from "vitest";
import { durationDays, durationWorkDays, formatDays, formatWorkDays } from "@/lib/dates";

describe("task duration", () => {
  it("counts inclusive calendar days from start through end", () => {
    expect(durationDays("2026-12-20", "2026-12-20")).toBe(1);
    expect(durationDays("2026-12-20", "2026-12-26")).toBe(7);
    expect(durationDays("2026-12-01", "2026-12-31")).toBe(31);
  });

  it("uses the available date when only start or end is set", () => {
    expect(durationDays("2026-12-20", null)).toBe(1);
    expect(durationDays(null, "2026-12-20")).toBe(1);
    expect(durationDays(null, null)).toBeNull();
  });

  it("formats Days as a plain number for the column", () => {
    expect(formatDays("2026-07-01", "2026-07-14")).toBe("14");
    expect(formatDays(null, null)).toBe("");
  });
});

describe("workday duration", () => {
  it("counts inclusive weekdays and skips Saturday and Sunday", () => {
    expect(durationWorkDays("2026-12-18", "2026-12-18")).toBe(1);
    expect(durationWorkDays("2026-12-19", "2026-12-20")).toBe(0);
    expect(durationWorkDays("2026-12-18", "2026-12-21")).toBe(2);
    expect(durationWorkDays("2026-07-01", "2026-07-14")).toBe(10);
  });

  it("returns 0 for a weekend-only milestone and empty when dates are missing", () => {
    expect(durationWorkDays("2026-12-20", null)).toBe(0);
    expect(durationWorkDays(null, null)).toBeNull();
    expect(formatWorkDays("2026-07-01", "2026-07-14")).toBe("10");
    expect(formatWorkDays(null, null)).toBe("");
  });
});
