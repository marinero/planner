"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ColumnMenu } from "@/components/column-menu";
import { NameResizeHandle } from "@/components/name-resize-handle";
import { SpaceFilterDialog, type SpaceOption } from "@/components/space-filter-dialog";
import { StatusBadge } from "@/components/status-badge";
import { StatusDot } from "@/components/status-dot";
import { useFittedWidths } from "@/components/use-fitted-widths";
import { useStoredWidths } from "@/components/use-stored-widths";
import { columnWidth } from "@/lib/column-width";
import { formatDays, formatRu, formatWorkDays, todayIso } from "@/lib/dates";
import { importantLabel, urgentLabel } from "@/lib/eisenhower";
import {
  assigneeNames,
  excludedTodoSpaces,
  filterAndSortTodoItems,
  normalizeTodoColumns,
  selectedTodoSpaces,
  overdueDays,
  TODO_COLUMN_LABELS,
  TODO_DEFAULT_COLUMNS,
  TODO_LOCKED_COLUMNS,
  todoCatalog,
  userOptionLabel,
  type TodoAssigneeFilter,
  type TodoItem,
  type TodoPerson,
} from "@/lib/todo";
import type { NavTeam } from "@/lib/types";

export function TodoBoard({
  items,
  users,
  teams,
  spaces,
  currentUser,
  storageUser,
}: {
  items: TodoItem[];
  users: TodoPerson[];
  teams: NavTeam[];
  spaces: SpaceOption[];
  currentUser: TodoPerson | null;
  storageUser?: string;
}) {
  const storagePrefix = `planner-todo:${storageUser || "local"}`;
  const catalog = useMemo(() => todoCatalog(items), [items]);
  const spaceIdsKey = spaces.map((space) => space.id).join("|");
  const spaceIds = useMemo(() => (spaceIdsKey ? spaceIdsKey.split("|") : []), [spaceIdsKey]);
  const projectIdsKey = spaces.flatMap((space) => space.projects.map((project) => project.id)).join("|");
  const projectIds = useMemo(() => (projectIdsKey ? projectIdsKey.split("|") : []), [projectIdsKey]);
  const [columns, setColumns] = useState(TODO_DEFAULT_COLUMNS);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [spacesOpen, setSpacesOpen] = useState(false);
  const [assignee, setAssignee] = useState<TodoAssigneeFilter>(currentUser ? "me" : "any");
  const [sortKey, setSortKey] = useState("start");
  const [selectedSpaceIds, setSelectedSpaceIds] = useState(spaceIds);
  const [selectedProjectIds, setSelectedProjectIds] = useState(projectIds);
  const [hydrated, setHydrated] = useState(false);
  const [widths, setColumnWidth] = useStoredWidths(`${storagePrefix}:widths`);
  const today = todayIso();

  useEffect(() => {
    setColumns(readColumns(`${storagePrefix}:columns`, catalog));
    setAssignee(readAssignee(`${storagePrefix}:assignee`, currentUser, users));
    setSortKey(readSort(`${storagePrefix}:sort`));
    setSelectedSpaceIds(readSelectedSpaces(`${storagePrefix}:spaces-excluded`, spaceIds));
    setSelectedProjectIds(readSelectedSpaces(`${storagePrefix}:projects-excluded`, projectIds));
    setHydrated(true);
  }, [catalog, currentUser, projectIds, spaceIds, storagePrefix, users]);

  const visibleColumns = normalizeTodoColumns(columns, catalog);
  const visibleColumnsKey = visibleColumns.join("|");

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(`${storagePrefix}:columns`, JSON.stringify(visibleColumns));
    localStorage.setItem(`${storagePrefix}:assignee`, assignee);
    localStorage.setItem(`${storagePrefix}:sort`, sortKey);
    localStorage.setItem(
      `${storagePrefix}:spaces-excluded`,
      JSON.stringify(excludedTodoSpaces(spaceIds, selectedSpaceIds)),
    );
    localStorage.setItem(
      `${storagePrefix}:projects-excluded`,
      JSON.stringify(excludedTodoSpaces(projectIds, selectedProjectIds)),
    );
  }, [assignee, hydrated, projectIds, selectedProjectIds, selectedSpaceIds, sortKey, spaceIds, storagePrefix, visibleColumnsKey]);
  const activeSort = visibleColumns.includes(sortKey) ? sortKey : visibleColumns.includes("start") ? "start" : visibleColumns[0];
  const rows = useMemo(
    () => filterAndSortTodoItems(items, assignee, activeSort, currentUser, users, teams, today, selectedSpaceIds, selectedProjectIds),
    [activeSort, assignee, currentUser, items, selectedProjectIds, selectedSpaceIds, teams, today, users],
  );
  const fitted = useFittedWidths(
    visibleColumns,
    TODO_COLUMN_LABELS,
    (key) =>
      key === "space"
        ? rows.map((row) => row.spaceName)
        : key === "project"
          ? rows.map((row) => row.projectName)
          : key === "assignees"
            ? rows.map((row) => assigneeNames(row).join(", "))
            : [],
    widths,
  );
  const widthOf = (key: string) => columnWidth(key, widths.name ?? 320, widths, fitted);

  function saveColumns(next: string[]) {
    setColumns(normalizeTodoColumns(next, catalog));
  }

  return (
    <div className="relative flex h-full flex-col">
      <div className="relative z-40 flex flex-wrap items-center gap-2 border-b border-stone-200 bg-white px-3 py-2">
        <label className="flex items-center gap-2 text-sm text-stone-600">
          Исполнители
          <select
            value={assignee}
            onChange={(event) => setAssignee(event.target.value as TodoAssigneeFilter)}
            className="rounded-md border border-stone-300 bg-white px-2 py-1 text-sm text-stone-800"
          >
            {currentUser ? <option value="me">Я</option> : null}
            <option value="any">Любой Исполнитель</option>
            <option value="none">Нет Исполнителя</option>
            {users.map((user) => (
              <option key={user.id} value={`user:${user.id}`}>
                {userOptionLabel(user, users)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-stone-600">
          Упорядочить по
          <select
            value={activeSort}
            onChange={(event) => setSortKey(event.target.value)}
            className="rounded-md border border-stone-300 bg-white px-2 py-1 text-sm text-stone-800"
          >
            {visibleColumns.map((key) => (
              <option key={key} value={key}>
                {TODO_COLUMN_LABELS[key] ?? key.replace(/^cf:/, "")}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => setSpacesOpen(true)}
          className="rounded-md border border-stone-300 px-2 py-1 text-sm text-stone-800"
        >
          {selectedSpaceIds.length === spaces.length && selectedProjectIds.length === projectIds.length
            ? "Spaces & Projects"
            : `Spaces & Projects · ${selectedProjectIds.length}`}
        </button>
        <div className="relative z-50 ml-auto">
          <button
            type="button"
            onClick={() => setColumnsOpen((open) => !open)}
            className="rounded-md border border-stone-300 px-2 py-1 text-sm"
          >
            Колонки
          </button>
          <ColumnMenu
            open={columnsOpen}
            columns={visibleColumns}
            catalog={catalog}
            locked={TODO_LOCKED_COLUMNS}
            labels={TODO_COLUMN_LABELS}
            onClose={() => setColumnsOpen(false)}
            onChange={saveColumns}
          />
        </div>
      </div>
      <div className="relative z-0 isolate min-h-0 flex-1 overflow-auto bg-white">
        <table
          className="border-collapse text-sm"
          style={{ width: visibleColumns.reduce((sum, key) => sum + widthOf(key), 0), tableLayout: "fixed" }}
        >
          <thead className="sticky top-0 z-10 bg-stone-100 text-left text-xs text-stone-600">
            <tr>
              {visibleColumns.map((key) => (
                <th
                  key={key}
                  className={`relative border-b border-stone-200 py-2 font-medium ${key === "name" ? "px-2 text-left" : "px-1"} ${centeredColumn(key) ? "text-center" : ""}`}
                  style={{ width: widthOf(key), minWidth: widthOf(key) }}
                >
                  {TODO_COLUMN_LABELS[key] ?? key.replace(/^cf:/, "")}
                  <NameResizeHandle
                    column={key}
                    label={TODO_COLUMN_LABELS[key] ?? key.replace(/^cf:/, "")}
                    width={widthOf(key)}
                    onWidth={(width) => setColumnWidth(key, width)}
                    className="absolute bottom-0 right-0 top-0 z-20 w-1.5 translate-x-1/2 cursor-col-resize hover:bg-stone-400"
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-stone-100 hover:bg-stone-50">
                {visibleColumns.map((key) => (
                  <td
                    key={key}
                    className={`py-1 ${key === "name" || key === "space" || key === "project" ? "overflow-hidden px-2" : "px-1"} ${centeredColumn(key) ? "text-center" : ""}`}
                    style={{ width: widthOf(key), maxWidth: widthOf(key) }}
                  >
                    <TodoCell row={row} column={key} today={today} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? <p className="px-3 py-6 text-sm text-stone-500">Нет задач</p> : null}
      </div>
      {spacesOpen ? (
        <SpaceFilterDialog
          spaces={spaces}
          selectedSpaceIds={selectedSpaceIds}
          selectedProjectIds={selectedProjectIds}
          onChange={({ spaceIds: nextSpaceIds, projectIds: nextProjectIds }) => {
            setSelectedSpaceIds(nextSpaceIds);
            setSelectedProjectIds(nextProjectIds);
          }}
          onClose={() => setSpacesOpen(false)}
        />
      ) : null}
    </div>
  );
}

function TodoCell({ row, column, today }: { row: TodoItem; column: string; today: string }) {
  if (column === "space") return <span className="block truncate" title={row.spaceName}>{row.spaceName}</span>;
  if (column === "project") return <span className="block truncate" title={row.projectName}>{row.projectName}</span>;
  if (column === "name") {
    return (
      <span className="flex min-w-0 items-center gap-1">
        <StatusDot status={row.status} color={row.statusColor} />
        {row.kind === "milestone" ? <span className="text-stone-400">◆</span> : null}
        <Link href={`/tasks/${row.id}`} className="min-w-0 truncate hover:underline">
          {row.name}
        </Link>
      </span>
    );
  }
  if (column === "status") return <StatusBadge status={row.status} color={row.statusColor} />;
  if (column === "start") return formatRu(row.startDate);
  if (column === "end") return formatRu(row.kind === "milestone" ? row.endDate || row.startDate : row.endDate);
  if (column === "days") return formatDays(row.startDate, row.kind === "milestone" ? row.endDate || row.startDate : row.endDate);
  if (column === "workdays" || column === "wdspent") return formatWorkDays(row.startDate, row.kind === "milestone" ? row.endDate || row.startDate : row.endDate);
  if (column === "assignees") return <span className="block truncate">{assigneeNames(row).join(", ")}</span>;
  if (column === "overdue") {
    const days = overdueDays(row, today);
    return days > 0 ? <span className="font-medium text-red-700">{days}</span> : "";
  }
  if (column === "priority") return row.priority ?? "";
  if (column === "urgent") return urgentLabel(row.urgent);
  if (column === "important") return importantLabel(row.important);
  if (column === "tags") return <span className="block truncate">{row.tags.join(", ")}</span>;
  if (column === "estimate") return row.timeEstimateMinutes == null ? "" : `${Math.round(row.timeEstimateMinutes / 60)} ч`;
  if (column.startsWith("cf:")) return <span className="block truncate">{row.customFields[column.slice(3)] ?? ""}</span>;
  return "";
}

function centeredColumn(key: string) {
  return key === "start" || key === "end" || key === "days" || key === "workdays" || key === "wdspent" || key === "status" || key === "urgent" || key === "important" || key === "overdue";
}

function readColumns(key: string, catalog: string[]) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return TODO_DEFAULT_COLUMNS;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== "string")) return TODO_DEFAULT_COLUMNS;
    return normalizeTodoColumns(parsed, catalog);
  } catch {
    return TODO_DEFAULT_COLUMNS;
  }
}

function readAssignee(key: string, currentUser: TodoPerson | null, users: TodoPerson[]): TodoAssigneeFilter {
  const fallback: TodoAssigneeFilter = currentUser ? "me" : "any";
  try {
    const raw = localStorage.getItem(key);
    if (raw === "me" || raw === "any" || raw === "none") return raw === "me" && !currentUser ? "any" : raw;
    if (raw?.startsWith("user:") && users.some((user) => `user:${user.id}` === raw)) return raw as TodoAssigneeFilter;
    return fallback;
  } catch {
    return fallback;
  }
}

function readSort(key: string) {
  try {
    return localStorage.getItem(key) || "start";
  } catch {
    return "start";
  }
}

function readSelectedSpaces(key: string, spaceIds: string[]) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return spaceIds;
    return selectedTodoSpaces(spaceIds, JSON.parse(raw) as unknown);
  } catch {
    return spaceIds;
  }
}
