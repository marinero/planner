import { describe, expect, it } from "vitest";
import { durationDays, formatDays } from "@/lib/dates";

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
