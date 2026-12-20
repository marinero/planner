import { daysBetween, durationDays, durationWorkDays, formatDays, formatWorkDays } from "./dates";
import { importantLabel, urgentLabel } from "./eisenhower";
import { isCanceledStatus, isCompletedStatus, statusPaint } from "./status";
import type { DirectoryUser, NavTeam, TaskRecord } from "./types";

export const TODO_DEFAULT_COLUMNS = ["space", "project", "name", "start", "end", "status", "assignees", "overdue"];
export const TODO_LOCKED_COLUMNS = ["space", "project", "name"];
export const TODO_BASE_COLUMNS = [
  "space",
  "project",
  "name",
  "start",
  "end",
  "days",
  "workdays",
  "wdspent",
  "status",
  "priority",
  "urgent",
  "important",
  "tags",
  "assignees",
  "estimate",
  "overdue",
];

export const TODO_COLUMN_LABELS: Record<string, string> = {
  space: "Space",
  project: "Проект",
  name: "Название",
  start: "Начало",
  end: "Конец",
  days: "Days",
  workdays: "WorkDays",
  wdspent: "WDSpent",
  status: "Статус",
  priority: "Приоритет",
  urgent: "Срочность",
  important: "Важность",
  tags: "Теги",
  assignees: "Исполнитель",
  estimate: "Оценка",
  overdue: "Overdue",
};

export type TodoAssigneeFilter = "me" | "any" | "none" | `user:${string}`;

export type TodoItem = TaskRecord & {
  spaceId: string;
  spaceName: string;
  projectName: string;
  assigneeUserIds: string[];
  assigneeTeamIds: string[];
};

export type TodoPerson = Pick<DirectoryUser, "id" | "name" | "email">;

export function isClosedStatus(status: string | null) {
  return (status ?? "").trim().toLowerCase() === "closed";
}

export function isOpenTodoStatus(status: string | null) {
  return !isCanceledStatus(status) && !isCompletedStatus(status) && !isClosedStatus(status);
}

export function isLeafTask(taskId: string, parentIds: Iterable<string | null>) {
  for (const parentId of parentIds) {
    if (parentId === taskId) return false;
  }
  return true;
}

export function todoCatalog(items: TodoItem[]) {
  const custom = new Set<string>();
  for (const item of items) {
    for (const key of Object.keys(item.customFields)) custom.add(`cf:${key}`);
  }
  return [...TODO_BASE_COLUMNS, ...custom];
}

export function normalizeTodoColumns(columns: string[], catalog: string[]) {
  const known = new Set(catalog);
  const next = columns.filter((key) => known.has(key) || key.startsWith("cf:"));
  const rest = next.filter((key) => !TODO_LOCKED_COLUMNS.includes(key));
  return [...TODO_LOCKED_COLUMNS, ...rest];
}

export function overdueDays(item: Pick<TodoItem, "kind" | "startDate" | "endDate">, today: string) {
  const due = item.kind === "milestone" ? item.endDate || item.startDate : item.endDate || item.startDate;
  if (!due || due >= today) return 0;
  return daysBetween(due, today);
}

export function assigneeNames(item: Pick<TodoItem, "assignees">) {
  return item.assignees.map((person) => person.name.trim()).filter(Boolean);
}

export function itemHasAssignee(item: Pick<TodoItem, "assignees" | "assigneeUserIds" | "assigneeTeamIds">) {
  return assigneeNames(item).length > 0 || item.assigneeUserIds.length > 0 || item.assigneeTeamIds.length > 0;
}

function namesMatch(left: string, right: string) {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

export function itemAssignedToUser(
  item: Pick<TodoItem, "assignees" | "assigneeUserIds" | "assigneeTeamIds">,
  user: TodoPerson,
  teams: NavTeam[],
) {
  if (item.assigneeUserIds.includes(user.id)) return true;
  const memberTeamIds = new Set(teams.filter((team) => team.members.some((member) => member.id === user.id)).map((team) => team.id));
  if (item.assigneeTeamIds.some((teamId) => memberTeamIds.has(teamId))) return true;
  if (item.assigneeUserIds.length > 0 || item.assigneeTeamIds.length > 0) return false;
  return assigneeNames(item).some((name) => namesMatch(name, user.name) || namesMatch(name, user.email));
}

export function matchesSpaceFilter(item: Pick<TodoItem, "spaceId">, selectedSpaceIds: string[] | null) {
  if (selectedSpaceIds == null) return true;
  return selectedSpaceIds.includes(item.spaceId);
}

export function matchesProjectFilter(item: Pick<TodoItem, "projectId">, selectedProjectIds: string[] | null) {
  if (selectedProjectIds == null) return true;
  return selectedProjectIds.includes(item.projectId);
}

export function selectedTodoSpaces(spaceIds: string[], excluded: unknown) {
  if (!Array.isArray(excluded) || excluded.some((item) => typeof item !== "string")) return spaceIds;
  const skip = new Set(excluded);
  return spaceIds.filter((id) => !skip.has(id));
}

export function excludedTodoSpaces(spaceIds: string[], selectedIds: string[]) {
  return spaceIds.filter((id) => !selectedIds.includes(id));
}

export function matchesAssigneeFilter(
  item: Pick<TodoItem, "assignees" | "assigneeUserIds" | "assigneeTeamIds">,
  filter: TodoAssigneeFilter,
  currentUser: TodoPerson | null,
  users: TodoPerson[],
  teams: NavTeam[],
) {
  if (filter === "any") return true;
  if (filter === "none") return !itemHasAssignee(item);
  if (filter === "me") return currentUser ? itemAssignedToUser(item, currentUser, teams) : true;
  const userId = filter.startsWith("user:") ? filter.slice(5) : "";
  const user = users.find((entry) => entry.id === userId);
  return user ? itemAssignedToUser(item, user, teams) : false;
}

export function todoCellText(item: TodoItem, key: string, today: string) {
  if (key === "space") return item.spaceName;
  if (key === "project") return item.projectName;
  if (key === "name") return item.name;
  if (key === "start") return item.startDate ?? "";
  if (key === "end") return (item.kind === "milestone" ? item.endDate || item.startDate : item.endDate) ?? "";
  if (key === "days") return formatDays(item.startDate, item.kind === "milestone" ? item.endDate || item.startDate : item.endDate);
  if (key === "workdays" || key === "wdspent") return formatWorkDays(item.startDate, item.kind === "milestone" ? item.endDate || item.startDate : item.endDate);
  if (key === "status") return statusPaint(item.status, item.statusColor).label;
  if (key === "priority") return item.priority ?? "";
  if (key === "urgent") return urgentLabel(item.urgent);
  if (key === "important") return importantLabel(item.important);
  if (key === "tags") return item.tags.join(", ");
  if (key === "assignees") return assigneeNames(item).join(", ");
  if (key === "estimate") return item.timeEstimateMinutes == null ? "" : String(item.timeEstimateMinutes);
  if (key === "overdue") return String(overdueDays(item, today));
  if (key.startsWith("cf:")) return item.customFields[key.slice(3)] ?? "";
  return "";
}

export function compareTodoItems(left: TodoItem, right: TodoItem, key: string, today: string) {
  if (key === "overdue") return overdueDays(right, today) - overdueDays(left, today) || left.name.localeCompare(right.name, "ru");
  if (key === "estimate") {
    const a = left.timeEstimateMinutes;
    const b = right.timeEstimateMinutes;
    if (a == null && b == null) return left.name.localeCompare(right.name, "ru");
    if (a == null) return 1;
    if (b == null) return -1;
    return a - b || left.name.localeCompare(right.name, "ru");
  }
  if (key === "days") {
    const a = durationDays(left.startDate, left.kind === "milestone" ? left.endDate || left.startDate : left.endDate);
    const b = durationDays(right.startDate, right.kind === "milestone" ? right.endDate || right.startDate : right.endDate);
    if (a == null && b == null) return left.name.localeCompare(right.name, "ru");
    if (a == null) return 1;
    if (b == null) return -1;
    return a - b || left.name.localeCompare(right.name, "ru");
  }
  if (key === "workdays" || key === "wdspent") {
    const a = durationWorkDays(left.startDate, left.kind === "milestone" ? left.endDate || left.startDate : left.endDate);
    const b = durationWorkDays(right.startDate, right.kind === "milestone" ? right.endDate || right.startDate : right.endDate);
    if (a == null && b == null) return left.name.localeCompare(right.name, "ru");
    if (a == null) return 1;
    if (b == null) return -1;
    return a - b || left.name.localeCompare(right.name, "ru");
  }
  if (key === "start" || key === "end") {
    const a = todoCellText(left, key, today);
    const b = todoCellText(right, key, today);
    if (!a && !b) return left.name.localeCompare(right.name, "ru");
    if (!a) return 1;
    if (!b) return -1;
    return a.localeCompare(b) || left.name.localeCompare(right.name, "ru");
  }
  const a = todoCellText(left, key, today);
  const b = todoCellText(right, key, today);
  if (!a && !b) return left.name.localeCompare(right.name, "ru");
  if (!a) return 1;
  if (!b) return -1;
  return a.localeCompare(b, "ru") || left.name.localeCompare(right.name, "ru");
}

export function filterAndSortTodoItems(
  items: TodoItem[],
  filter: TodoAssigneeFilter,
  sortKey: string,
  currentUser: TodoPerson | null,
  users: TodoPerson[],
  teams: NavTeam[],
  today: string,
  selectedSpaceIds: string[] | null = null,
  selectedProjectIds: string[] | null = null,
) {
  return items
    .filter(
      (item) =>
        isOpenTodoStatus(item.status) &&
        matchesAssigneeFilter(item, filter, currentUser, users, teams) &&
        matchesSpaceFilter(item, selectedSpaceIds) &&
        matchesProjectFilter(item, selectedProjectIds),
    )
    .sort((left, right) => compareTodoItems(left, right, sortKey, today));
}

export function userOptionLabel(user: TodoPerson, users: TodoPerson[]) {
  const twins = users.filter((entry) => namesMatch(entry.name, user.name)).length;
  return twins > 1 ? `${user.name} (${user.email})` : user.name;
}
