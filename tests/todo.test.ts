import { describe, expect, it } from "vitest";
import {
  compareTodoItems,
  filterAndSortTodoItems,
  isLeafTask,
  isOpenTodoStatus,
  itemAssignedToUser,
  matchesAssigneeFilter,
  matchesSpaceFilter,
  normalizeTodoColumns,
  overdueDays,
  type TodoItem,
} from "@/lib/todo";
import type { NavTeam } from "@/lib/types";

const today = "2026-12-19";

function item(patch: Partial<TodoItem> & Pick<TodoItem, "id" | "name">): TodoItem {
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
    spaceId: "s1",
    spaceName: "Space",
    projectName: "Project",
    assigneeUserIds: [],
    assigneeTeamIds: [],
    ...patch,
  };
}

const me = { id: "u1", name: "Monia", email: "monia@example.com" };
const other = { id: "u2", name: "Stanislav Manchinskii", email: "stan@example.com" };
const teams: NavTeam[] = [{ id: "t1", name: "Family", members: [{ id: "u1", name: "Monia", email: "monia@example.com" }] }];

describe("todo aggregation", () => {
  it("keeps open statuses and drops completed or canceled", () => {
    expect(isOpenTodoStatus("to do")).toBe(true);
    expect(isOpenTodoStatus("in progress")).toBe(true);
    expect(isOpenTodoStatus(null)).toBe(true);
    expect(isOpenTodoStatus("completed")).toBe(false);
    expect(isOpenTodoStatus("complete")).toBe(false);
    expect(isOpenTodoStatus("canceled")).toBe(false);
    expect(isOpenTodoStatus("cancelled")).toBe(false);
    expect(isOpenTodoStatus("closed")).toBe(false);
    expect(isOpenTodoStatus("Closed")).toBe(false);
  });

  it("treats tasks with children as groups", () => {
    expect(isLeafTask("a", [null, "a"])).toBe(false);
    expect(isLeafTask("b", [null, "a"])).toBe(true);
  });

  it("keeps Space and Name even when they are already selected", () => {
    const catalog = ["space", "name", "start", "end", "status", "assignees", "overdue", "priority"];
    expect(normalizeTodoColumns(["space", "name", "start", "priority"], catalog)).toEqual(["space", "name", "start", "priority"]);
    expect(normalizeTodoColumns(["start", "end"], catalog)).toEqual(["space", "name", "start", "end"]);
  });

  it("counts overdue days from the due date", () => {
    expect(overdueDays({ kind: "task", startDate: "2026-12-01", endDate: "2026-12-10" }, today)).toBe(9);
    expect(overdueDays({ kind: "milestone", startDate: "2026-12-19", endDate: "2026-12-19" }, today)).toBe(0);
    expect(overdueDays({ kind: "task", startDate: null, endDate: null }, today)).toBe(0);
  });
});

describe("todo assignee filter", () => {
  it("matches the current user by name, email, id or team", () => {
    expect(itemAssignedToUser(item({ id: "1", name: "A", assignees: [{ name: "Monia" }] }), me, teams)).toBe(true);
    expect(itemAssignedToUser(item({ id: "2", name: "B", assignees: [{ name: "monia@example.com" }] }), me, teams)).toBe(true);
    expect(itemAssignedToUser(item({ id: "3", name: "C", assigneeUserIds: ["u1"] }), me, teams)).toBe(true);
    expect(itemAssignedToUser(item({ id: "4", name: "D", assigneeTeamIds: ["t1"] }), me, teams)).toBe(true);
    expect(itemAssignedToUser(item({ id: "5", name: "E", assignees: [{ name: "Stanislav Manchinskii" }] }), me, teams)).toBe(false);
  });

  it("filters any, none and a chosen user", () => {
    const assigned = item({ id: "1", name: "A", assignees: [{ name: "Stanislav Manchinskii" }] });
    const empty = item({ id: "2", name: "B" });
    expect(matchesAssigneeFilter(assigned, "any", me, [me, other], teams)).toBe(true);
    expect(matchesAssigneeFilter(empty, "none", me, [me, other], teams)).toBe(true);
    expect(matchesAssigneeFilter(assigned, "none", me, [me, other], teams)).toBe(false);
    expect(matchesAssigneeFilter(assigned, "user:u2", me, [me, other], teams)).toBe(true);
    expect(matchesAssigneeFilter(assigned, "me", me, [me, other], teams)).toBe(false);
  });
});

describe("todo space filter", () => {
  it("includes every space by default and keeps only checked spaces", () => {
    const finance = item({ id: "1", name: "Pay", spaceId: "s-finance", spaceName: "Finance" });
    const health = item({ id: "2", name: "Run", spaceId: "s-health", spaceName: "Health" });
    expect(matchesSpaceFilter(finance, null)).toBe(true);
    expect(matchesSpaceFilter(health, ["s-finance"])).toBe(false);
    expect(matchesSpaceFilter(finance, ["s-finance"])).toBe(true);
    const rows = filterAndSortTodoItems([finance, health], "any", "name", me, [me], teams, today, ["s-health"]);
    expect(rows.map((row) => row.name)).toEqual(["Run"]);
  });
});

describe("todo sorting", () => {
  it("sorts by start date and keeps empty dates last", () => {
    const rows = filterAndSortTodoItems(
      [
        item({ id: "1", name: "Later", startDate: "2026-12-20" }),
        item({ id: "2", name: "None" }),
        item({ id: "3", name: "Soon", startDate: "2026-12-01" }),
        item({ id: "4", name: "Done", startDate: "2026-11-01", status: "completed" }),
        item({ id: "5", name: "Closed", startDate: "2026-11-02", status: "Closed" }),
      ],
      "any",
      "start",
      me,
      [me],
      teams,
      today,
    );
    expect(rows.map((row) => row.name)).toEqual(["Soon", "Later", "None"]);
  });

  it("sorts overdue items first", () => {
    const left = item({ id: "1", name: "Old", endDate: "2026-12-01" });
    const right = item({ id: "2", name: "Fresh", endDate: "2026-12-18" });
    expect(compareTodoItems(left, right, "overdue", today)).toBeLessThan(0);
  });
});
