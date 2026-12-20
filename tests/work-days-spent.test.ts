import { describe, expect, it } from "vitest";
import { buildForest, workDaysSpent } from "@/lib/tree";
import type { TaskRecord } from "@/lib/types";

function task(patch: Partial<TaskRecord> & Pick<TaskRecord, "id" | "name">): TaskRecord {
  return {
    projectId: "p1",
    parentId: null,
    kind: "task",
    markdownDescription: "",
    textContent: "",
    startDate: null,
    endDate: null,
    timeEstimateMinutes: null,
    timeSpentMinutes: null,
    status: "to do",
    statusColor: null,
    priority: null,
    urgent: null,
    important: null,
    tags: [],
    assignees: [],
    customFields: {},
    checklists: [],
    attachments: [],
    sortOrder: 0,
    ...patch,
  };
}

describe("WDSpent", () => {
  it("equals WorkDays for a leaf task", () => {
    const [leaf] = buildForest([
      task({ id: "a", name: "Vacation", startDate: "2026-07-01", endDate: "2026-07-14" }),
    ]);
    expect(workDaysSpent(leaf)).toBe(10);
  });

  it("sums only non-summary descendants and ignores the summary span", () => {
    const forest = buildForest([
      task({ id: "root", name: "Trip", startDate: "2026-12-01", endDate: "2026-12-31" }),
      task({ id: "week", name: "Week", parentId: "root", startDate: "2026-12-14", endDate: "2026-12-18", sortOrder: 1 }),
      task({ id: "group", name: "Group", parentId: "root", sortOrder: 2 }),
      task({ id: "weekend", name: "Weekend", parentId: "group", startDate: "2026-12-19", endDate: "2026-12-20", sortOrder: 1 }),
      task({ id: "next", name: "Next", parentId: "group", startDate: "2026-12-21", endDate: "2026-12-22", sortOrder: 2 }),
      task({ id: "open", name: "Open", parentId: "root", sortOrder: 3 }),
    ]);
    const root = forest[0];
    const group = root.children.find((node) => node.id === "group");
    expect(workDaysSpent(root.children[0])).toBe(5);
    expect(workDaysSpent(group!)).toBe(2);
    expect(workDaysSpent(root)).toBe(7);
  });

  it("adds overlapping leaf workdays instead of using the parent span", () => {
    const forest = buildForest([
      task({ id: "root", name: "Overlap" }),
      task({ id: "a", name: "A", parentId: "root", startDate: "2026-12-14", endDate: "2026-12-18", sortOrder: 1 }),
      task({ id: "b", name: "B", parentId: "root", startDate: "2026-12-14", endDate: "2026-12-18", sortOrder: 2 }),
    ]);
    expect(workDaysSpent(forest[0])).toBe(10);
  });
});
