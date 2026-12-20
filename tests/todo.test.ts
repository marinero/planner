import { describe, expect, it } from "vitest";
import {
  compareTodoItems,
  excludedTodoSpaces,
  filterAndSortTodoItems,
  isClosedStatus,
  isLeafTask,
  isOpenTodoStatus,
  itemAssignedToUser,
  matchesAssigneeFilter,
  matchesProjectFilter,
  matchesSpaceFilter,
  normalizeTodoColumns,
  overdueDays,
  selectedTodoSpaces,
  TODO_DEFAULT_COLUMNS,
  TODO_LOCKED_COLUMNS,
  todoCatalog,
  todoCellText,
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
    expect(isClosedStatus(" Closed ")).toBe(true);
    expect(isClosedStatus("to do")).toBe(false);
  });

  it("treats tasks with children as groups", () => {
    expect(isLeafTask("a", [null, "a"])).toBe(false);
    expect(isLeafTask("b", [null, "a"])).toBe(true);
  });

  it("keeps Space, Project and Name even when they are already selected", () => {
    const catalog = ["space", "project", "name", "start", "end", "status", "assignees", "overdue", "priority"];
    expect(normalizeTodoColumns(["space", "project", "name", "start", "priority"], catalog)).toEqual([
      "space",
      "project",
      "name",
      "start",
      "priority",
    ]);
    expect(normalizeTodoColumns(["start", "end"], catalog)).toEqual(["space", "project", "name", "start", "end"]);
    expect(normalizeTodoColumns(["space", "name", "start"], catalog)).toEqual(["space", "project", "name", "start"]);
  });

  it("places Project after Space in the default To Do columns", () => {
    expect(TODO_LOCKED_COLUMNS).toEqual(["space", "project", "name"]);
    expect(TODO_DEFAULT_COLUMNS.slice(0, 3)).toEqual(["space", "project", "name"]);
    expect(todoCatalog([item({ id: "1", name: "A" })]).slice(0, 3)).toEqual(["space", "project", "name"]);
    expect(todoCellText(item({ id: "1", name: "A", projectName: "Website" }), "project", today)).toBe("Website");
  });

  it("counts overdue days from the due date", () => {
    expect(overdueDays({ kind: "task", startDate: "2026-12-01", endDate: "2026-12-10" }, today)).toBe(9);
    expect(overdueDays({ kind: "milestone", startDate: "2026-12-19", endDate: "2026-12-19" }, today)).toBe(0);
    expect(overdueDays({ kind: "task", startDate: null, endDate: null }, today)).toBe(0);
  });

  it("shows Days as the inclusive length of the task", () => {
    expect(todoCatalog([item({ id: "1", name: "A" })])).toContain("days");
    expect(todoCellText(item({ id: "1", name: "Vacation", startDate: "2026-07-01", endDate: "2026-07-14" }), "days", today)).toBe("14");
    expect(todoCellText(item({ id: "2", name: "Milestone", kind: "milestone", startDate: "2026-07-01", endDate: "2026-07-01" }), "days", today)).toBe("1");
    expect(todoCellText(item({ id: "3", name: "Open" }), "days", today)).toBe("");
  });

  it("shows WorkDays without Saturday and Sunday", () => {
    expect(todoCatalog([item({ id: "1", name: "A" })])).toContain("workdays");
    expect(todoCellText(item({ id: "1", name: "Vacation", startDate: "2026-07-01", endDate: "2026-07-14" }), "workdays", today)).toBe("10");
    expect(todoCellText(item({ id: "2", name: "Weekend", startDate: "2026-12-19", endDate: "2026-12-20" }), "workdays", today)).toBe("0");
  });

  it("shows WDSpent equal to WorkDays for a To Do leaf", () => {
    expect(todoCatalog([item({ id: "1", name: "A" })])).toContain("wdspent");
    expect(todoCellText(item({ id: "1", name: "Vacation", startDate: "2026-07-01", endDate: "2026-07-14" }), "wdspent", today)).toBe("10");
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

  it("matches a linked assignee by user id even when two users share a name", () => {
    const gmail = { id: "u-gmail", name: "Stanislav Manchinskii", email: "monia.ru@gmail.com" };
    const ringcentral = { id: "u-ring", name: "Stanislav Manchinskii", email: "s.manchinskii@ringcentral.com" };
    const linkedToGmail = item({
      id: "1",
      name: "Pay",
      assignees: [{ name: "Stanislav Manchinskii" }],
      assigneeUserIds: ["u-gmail"],
    });
    const linkedToRingcentral = item({
      id: "2",
      name: "Venue",
      assignees: [],
      assigneeUserIds: ["u-ring"],
    });
    expect(itemAssignedToUser(linkedToGmail, gmail, teams)).toBe(true);
    expect(itemAssignedToUser(linkedToGmail, ringcentral, teams)).toBe(false);
    expect(itemAssignedToUser(linkedToRingcentral, ringcentral, teams)).toBe(true);
    expect(itemAssignedToUser(linkedToRingcentral, gmail, teams)).toBe(false);
    expect(
      filterAndSortTodoItems([linkedToGmail, linkedToRingcentral], "user:u-ring", "name", ringcentral, [gmail, ringcentral], teams, today).map(
        (row) => row.name,
      ),
    ).toEqual(["Venue"]);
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

  it("shows every space when the filter is unset and hides all rows when none are checked", () => {
    const finance = item({ id: "1", name: "Pay", spaceId: "s-finance", spaceName: "Finance" });
    const health = item({ id: "2", name: "Run", spaceId: "s-health", spaceName: "Health" });
    expect(filterAndSortTodoItems([finance, health], "any", "name", me, [me], teams, today).map((row) => row.name)).toEqual([
      "Pay",
      "Run",
    ]);
    expect(filterAndSortTodoItems([finance, health], "any", "name", me, [me], teams, today, []).map((row) => row.name)).toEqual([]);
  });

  it("keeps closed tasks out even when their space is selected", () => {
    const open = item({ id: "1", name: "Open", spaceId: "s-finance" });
    const closed = item({ id: "2", name: "Closed", spaceId: "s-finance", status: "Closed" });
    const rows = filterAndSortTodoItems([open, closed], "any", "name", me, [me], teams, today, ["s-finance"]);
    expect(rows.map((row) => row.name)).toEqual(["Open"]);
  });

  it("defaults to all spaces and keeps newly added spaces selected", () => {
    expect(selectedTodoSpaces(["s1", "s2"], null)).toEqual(["s1", "s2"]);
    expect(selectedTodoSpaces(["s1", "s2"], ["s2"])).toEqual(["s1"]);
    expect(selectedTodoSpaces(["s1", "s2", "s3"], ["s2"])).toEqual(["s1", "s3"]);
    expect(excludedTodoSpaces(["s1", "s2", "s3"], ["s1", "s3"])).toEqual(["s2"]);
  });

  it("includes every project by default and keeps only checked projects", () => {
    const taxes = item({ id: "1", name: "Pay tax", spaceId: "s-finance", projectId: "p-taxes", projectName: "Taxes" });
    const banks = item({ id: "2", name: "Open bank", spaceId: "s-finance", projectId: "p-banks", projectName: "Banks" });
    expect(matchesProjectFilter(taxes, null)).toBe(true);
    expect(matchesProjectFilter(banks, ["p-taxes"])).toBe(false);
    expect(matchesProjectFilter(taxes, ["p-taxes"])).toBe(true);
    const rows = filterAndSortTodoItems([taxes, banks], "any", "name", me, [me], teams, today, ["s-finance"], ["p-banks"]);
    expect(rows.map((row) => row.name)).toEqual(["Open bank"]);
  });

  it("hides a project even when its space stays selected", () => {
    const taxes = item({ id: "1", name: "Pay tax", spaceId: "s-finance", projectId: "p-taxes" });
    const run = item({ id: "2", name: "Run", spaceId: "s-health", projectId: "p-health" });
    expect(filterAndSortTodoItems([taxes, run], "any", "name", me, [me], teams, today, ["s-finance", "s-health"], ["p-health"]).map((row) => row.name)).toEqual([
      "Run",
    ]);
    expect(filterAndSortTodoItems([taxes, run], "any", "name", me, [me], teams, today, ["s-finance"], ["p-taxes", "p-health"]).map((row) => row.name)).toEqual([
      "Pay tax",
    ]);
  });

  it("defaults to all projects and keeps newly added projects selected", () => {
    expect(selectedTodoSpaces(["p1", "p2"], null)).toEqual(["p1", "p2"]);
    expect(selectedTodoSpaces(["p1", "p2", "p3"], ["p2"])).toEqual(["p1", "p3"]);
    expect(excludedTodoSpaces(["p1", "p2", "p3"], ["p1", "p3"])).toEqual(["p2"]);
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
