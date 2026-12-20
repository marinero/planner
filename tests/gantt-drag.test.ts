import { describe, expect, it } from "vitest";
import { dayDelta, dragUpdates, limitedDragDays, resizeLeaf, shiftLeaf } from "@/lib/gantt-drag";

const task = {
  id: "task-1",
  kind: "task" as const,
  startDate: "2026-06-04",
  endDate: "2026-06-15",
};

describe("gantt drag", () => {
  it("snaps pointer movement to whole days", () => {
    expect(dayDelta(23, 16)).toBe(1);
    expect(dayDelta(25, 16)).toBe(2);
    expect(dayDelta(-8, 16)).toBe(-1);
    expect(dayDelta(-7, 16)).toBe(0);
    expect(dayDelta(10, 0)).toBe(0);
  });

  it("moves both dates of a task and keeps a milestone on one day", () => {
    expect(shiftLeaf(task, 3)).toEqual({ id: "task-1", startDate: "2026-06-07", endDate: "2026-06-18" });
    expect(shiftLeaf({ ...task, kind: "milestone", endDate: "2026-06-04" }, -2)).toEqual({
      id: "task-1",
      startDate: "2026-06-02",
      endDate: "2026-06-02",
    });
  });

  it("resizes from either edge and stops at a one-day bar", () => {
    expect(resizeLeaf(task, 4, "end")).toEqual({ id: "task-1", startDate: "2026-06-04", endDate: "2026-06-19" });
    expect(resizeLeaf(task, -3, "start")).toEqual({ id: "task-1", startDate: "2026-06-01", endDate: "2026-06-15" });
    expect(limitedDragDays(task, -20, "end")).toBe(-11);
    expect(limitedDragDays(task, 20, "start")).toBe(11);
    expect(resizeLeaf(task, -20, "end")).toEqual({ id: "task-1", startDate: "2026-06-04", endDate: "2026-06-04" });
    expect(resizeLeaf(task, 20, "start")).toEqual({ id: "task-1", startDate: "2026-06-15", endDate: "2026-06-15" });
  });

  it("builds schedule updates only when the day delta is not zero", () => {
    expect(dragUpdates([task], 0, "move")).toEqual([]);
    expect(dragUpdates([task], 2, "end")).toEqual([{ id: "task-1", startDate: "2026-06-04", endDate: "2026-06-17" }]);
  });
});
