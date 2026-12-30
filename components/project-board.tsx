"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AddTaskButton } from "@/components/add-task-control";
import { ColumnMenu } from "@/components/column-menu";
import { EisenhowerMatrix } from "@/components/eisenhower-matrix";
import { GanttChart } from "@/components/gantt-chart";
import { MonthCalendar } from "@/components/month-calendar";
import { SelectionBar } from "@/components/selection-bar";
import { TaskSheet } from "@/components/task-sheet";
import { useCollapsedNodes } from "@/components/use-collapsed-nodes";
import { useStoredNumber } from "@/components/use-stored-number";
import { useFittedWidths } from "@/components/use-fitted-widths";
import { useStoredWidths } from "@/components/use-stored-widths";
import { clampNameWidth, NAME_WIDTH_DEFAULT } from "@/lib/column-width";
import { datesForKind } from "@/lib/dates";
import { applyPlacement, collectDescendants, rootsInOrder } from "@/lib/placement";
import { statusPaint } from "@/lib/status";
import { COLUMN_LABELS, type Dependency, type DirectoryUser, type NavSpace, type NavTeam, type ScheduleUpdate, type TaskRecord } from "@/lib/types";

type View = "gantt" | "calendar" | "list" | "matrix";

export function ProjectBoard({
  projectId,
  tasks,
  dependencies,
  initialColumns,
  storageUser,
  canEdit = false,
  nav = [],
  users = [],
  teams = [],
}: {
  projectId: string;
  tasks: TaskRecord[];
  dependencies: Dependency[];
  initialColumns: Record<"gantt" | "list", string[]>;
  storageUser?: string;
  canEdit?: boolean;
  nav?: NavSpace[];
  users?: DirectoryUser[];
  teams?: NavTeam[];
}) {
  const [view, setView] = useState<View>("gantt");
  const [collapsed, setCollapsed] = useCollapsedNodes(`planner-tree:${storageUser || "local"}:${projectId}`);
  const [storedNameWidth, setStoredNameWidth] = useStoredNumber(`planner-name-width:${storageUser || "local"}:${projectId}`, NAME_WIDTH_DEFAULT);
  const nameWidth = clampNameWidth(storedNameWidth);
  const [widths, setColumnWidth] = useStoredWidths(`planner-column-widths:${storageUser || "local"}:${projectId}`, nameWidth);
  const router = useRouter();
  const [items, setItems] = useState(tasks);
  const [columns, setColumns] = useState(initialColumns);
  const fitted = useFittedWidths(
    [...new Set([...columns.gantt, ...columns.list])],
    COLUMN_LABELS,
    (key) => (key === "assignees" ? items.map((item) => item.assignees.map((person) => person.name).join(", ")) : []),
    widths,
  );
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const anchor = useRef<string | null>(null);
  const [error, setError] = useState("");
  const appliedStructure = useRef<string | null>(null);
  const propsStructure = useRef(structureStamp(tasks));
  const liveLoaded = useRef(false);
  const itemsRef = useRef(items);
  const scheduleSeq = useRef(0);
  const scheduleChain = useRef(Promise.resolve());
  const loadSeq = useRef(0);
  itemsRef.current = items;

  useEffect(() => {
    const next = structureStamp(tasks);
    if (appliedStructure.current === next) return;
    if (liveLoaded.current && next === propsStructure.current) return;
    propsStructure.current = next;
    appliedStructure.current = next;
    setItems(tasks);
  }, [tasks]);

  useEffect(() => {
    let cancel = false;
    async function loadTasks() {
      const seq = ++loadSeq.current;
      const response = await fetch(`/api/projects/${projectId}/tasks?full=1`, { cache: "no-store" });
      if (!response.ok) return;
      const next = (await response.json()) as TaskRecord[];
      if (cancel || seq !== loadSeq.current || !Array.isArray(next)) return;
      liveLoaded.current = true;
      appliedStructure.current = structureStamp(next);
      setItems(next);
    }
    void loadTasks();
    function onShow() {
      void loadTasks();
    }
    window.addEventListener("pageshow", onShow);
    window.addEventListener("popstate", onShow);
    return () => {
      cancel = true;
      window.removeEventListener("pageshow", onShow);
      window.removeEventListener("popstate", onShow);
    };
  }, [projectId, tasks]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setSelected(new Set());
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const catalog = useMemo(() => {
    const keys = ["name", "start", "end", "days", "workdays", "wdspent", "status", "priority", "urgent", "important", "tags", "assignees", "estimate"];
    const custom = new Set<string>();
    for (const task of items) {
      for (const key of Object.keys(task.customFields)) custom.add(`cf:${key}`);
    }
    return [...keys, ...custom];
  }, [items]);

  const gridView = view === "gantt" || view === "list";
  const activeColumns = gridView ? columns[view] : [];

  function onSchedule(updates: ScheduleUpdate[]) {
    if (!canEdit || updates.length === 0) return;
    const seq = ++scheduleSeq.current;
    const previous = new Map(
      itemsRef.current
        .filter((task) => updates.some((update) => update.id === task.id))
        .map((task) => [task.id, { startDate: task.startDate, endDate: task.endDate }]),
    );
    setItems((current) =>
      current.map((task) => {
        const update = updates.find((item) => item.id === task.id);
        return update ? { ...task, startDate: update.startDate, endDate: update.endDate } : task;
      }),
    );
    scheduleChain.current = scheduleChain.current.catch(() => undefined).then(async () => {
      const response = await fetch(`/api/projects/${projectId}/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updates }),
      });
      if (seq !== scheduleSeq.current) return;
      if (!response.ok) {
        setItems((current) =>
          current.map((task) => {
            const before = previous.get(task.id);
            return before ? { ...task, startDate: before.startDate, endDate: before.endDate } : task;
          }),
        );
        setError("Не удалось сохранить даты");
      } else {
        setError("");
      }
    });
  }

  async function saveColumnList(next: string[]) {
    if (!canEdit || (view !== "gantt" && view !== "list")) return;
    setColumns({ ...columns, [view]: next });
    const response = await fetch(`/api/projects/${projectId}/columns`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ view, columns: next }),
    });
    if (!response.ok) setError("Не удалось сохранить колонки");
    else setError("");
  }

  async function createItem(parentId: string | null, kind: "task" | "milestone") {
    if (!canEdit) return;
    const response = await fetch(`/api/projects/${projectId}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ parentId, kind }),
    });
    if (!response.ok) {
      setError("Не удалось создать");
      return;
    }
    const created = (await response.json()) as TaskRecord;
    loadSeq.current += 1;
    setItems((current) => [...current, created]);
    appliedStructure.current = structureStamp([...itemsRef.current, created]);
    if (parentId) {
      setCollapsed((current) => {
        const next = new Set(current);
        next.delete(parentId);
        return next;
      });
    }
    setError("");
    router.refresh();
  }

  async function onFlags(id: string, patch: { urgent?: boolean | null; important?: boolean | null }) {
    if (!canEdit) return;
    const previous = items;
    setItems((current) => current.map((task) => (task.id === id ? { ...task, ...patch } : task)));
    const response = await fetch(`/api/tasks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!response.ok) {
      setItems(previous);
      setError("Не удалось сохранить матрицу");
    } else {
      setError("");
    }
  }

  async function onStatus(id: string, status: string) {
    if (!canEdit) return;
    const paint = statusPaint(status);
    const previous = items;
    setItems((current) => current.map((task) => (task.id === id ? { ...task, status: paint.status, statusColor: paint.color } : task)));
    const response = await fetch(`/api/tasks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: paint.status }),
    });
    if (!response.ok) {
      setItems(previous);
      setError("Не удалось сохранить статус");
    } else {
      setError("");
    }
  }

  function onSelect(id: string, shift: boolean, visibleIds: string[]) {
    setSelected((current) => {
      const next = new Set(current);
      if (shift && anchor.current) {
        const from = visibleIds.indexOf(anchor.current);
        const to = visibleIds.indexOf(id);
        if (from >= 0 && to >= 0) {
          const [start, end] = from < to ? [from, to] : [to, from];
          for (let index = start; index <= end; index += 1) next.add(visibleIds[index]);
          return next;
        }
      }
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    anchor.current = id;
  }

  async function postBulk(body: unknown) {
    return fetch(`/api/projects/${projectId}/bulk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  async function onPlace(ids: string[], parentId: string | null, beforeId: string | null) {
    if (!canEdit || ids.length === 0) return;
    const previous = items;
    setItems(applyPlacement(items, ids, parentId, beforeId));
    const response = await postBulk({ action: "place", ids, parentId, beforeId });
    if (!response.ok) {
      setItems(previous);
      setError("Не удалось переместить");
      return;
    }
    setError("");
    await adoptOrder();
  }

  async function adoptOrder() {
    const response = await fetch(`/api/projects/${projectId}/tasks`, { cache: "no-store" });
    if (!response.ok) return;
    const outline = (await response.json()) as { id: string; parentId: string | null; sortOrder: number }[];
    if (!Array.isArray(outline)) return;
    const byId = new Map(outline.map((task) => [task.id, task]));
    setItems((current) =>
      current.flatMap((task) => {
        const next = byId.get(task.id);
        if (!next) return [];
        const sortOrder = Number(next.sortOrder);
        if (next.parentId === task.parentId && sortOrder === task.sortOrder) return [task];
        return [{ ...task, parentId: next.parentId, sortOrder }];
      }),
    );
  }

  async function onBulkKind(kind: "task" | "milestone") {
    if (!canEdit || selected.size === 0) return;
    const ids = [...selected];
    const previous = items;
    setItems((current) =>
      current.map((task) => (ids.includes(task.id) ? { ...task, kind, ...datesForKind(kind, task.startDate, task.endDate) } : task)),
    );
    const response = await postBulk({ action: "kind", ids, kind });
    if (!response.ok) {
      setItems(previous);
      setError("Не удалось изменить тип");
    } else {
      setError("");
    }
  }

  async function onBulkStatus(status: string) {
    if (!canEdit || selected.size === 0) return;
    const ids = [...selected];
    const paint = statusPaint(status);
    const touched = collectDescendants(items, ids);
    const previous = items;
    setItems((current) => current.map((task) => (touched.has(task.id) ? { ...task, status: paint.status, statusColor: paint.color } : task)));
    const response = await postBulk({ action: "status", ids, status });
    if (!response.ok) {
      setItems(previous);
      setError("Не удалось сохранить статус");
    } else {
      setError("");
    }
  }

  async function onBulkAssignee(assignee: { kind: "user" | "team"; id: string } | null) {
    if (!canEdit || selected.size === 0) return;
    const ids = [...selected];
    const name = assignee == null ? null : assignee.kind === "user" ? users.find((user) => user.id === assignee.id)?.name : teams.find((team) => team.id === assignee.id)?.name;
    const previous = items;
    setItems((current) => current.map((task) => (ids.includes(task.id) ? { ...task, assignees: name ? [{ name }] : [] } : task)));
    const response = await postBulk({ action: "assignee", ids, assignee });
    if (!response.ok) {
      setItems(previous);
      setError("Не удалось сохранить исполнителя");
    } else {
      setError("");
    }
  }

  async function onBulkMove(targetProjectId: string, parentId: string | null) {
    if (!canEdit || selected.size === 0) return;
    const ids = rootsInOrder(items, selected);
    const previous = items;
    const previousSelected = selected;
    if (targetProjectId === projectId) setItems(applyPlacement(items, ids, parentId, null));
    else {
      const gone = collectDescendants(items, ids);
      setItems((current) => current.filter((task) => !gone.has(task.id)));
    }
    setSelected(new Set());
    const response = await postBulk({ action: "move", ids, targetProjectId, parentId });
    if (!response.ok) {
      setItems(previous);
      setSelected(previousSelected);
      setError("Не удалось переместить");
      return;
    }
    setError("");
    await adoptOrder();
  }

  async function onBulkDelete() {
    if (!canEdit || selected.size === 0) return;
    if (!window.confirm("Удалить выбранные задачи? Вложенные тоже будут удалены.")) return;
    const ids = [...selected];
    const gone = collectDescendants(items, ids);
    const previous = items;
    setItems((current) => current.filter((task) => !gone.has(task.id)));
    setSelected(new Set());
    const response = await postBulk({ action: "delete", ids });
    if (!response.ok) {
      setItems(previous);
      setSelected(new Set(ids));
      setError("Не удалось удалить");
    } else {
      setError("");
    }
  }

  const gridProps = {
    tasks: items,
    collapsed,
    setCollapsed,
    onSchedule,
    onAdd: (parentId: string, kind: "task" | "milestone") => void createItem(parentId, kind),
    onStatus,
    onFlag: (id: string, field: "urgent" | "important", value: boolean) => void onFlags(id, { [field]: value }),
    canEdit,
    nameWidth: widths.name ?? nameWidth,
    widths: { ...fitted, ...widths },
    onNameWidth: (width: number) => {
      setStoredNameWidth(clampNameWidth(width));
      setColumnWidth("name", width);
    },
    onColumnWidth: (key: string, width: number) => {
      setColumnWidth(key, width);
      if (key === "name") setStoredNameWidth(clampNameWidth(width));
    },
    selected,
    onSelect,
    onPlace: (ids: string[], parentId: string | null, beforeId: string | null) => void onPlace(ids, parentId, beforeId),
  };

  return (
    <div className="relative flex h-full flex-col">
      <div className="relative z-40 flex items-center gap-2 border-b border-stone-200 bg-white px-3 py-2">
        {canEdit ? <AddTaskButton onCreate={(kind) => void createItem(null, kind)} /> : null}
        {(
          [
            ["gantt", "Гант"],
            ["calendar", "Календарь"],
            ["list", "Лист"],
            ["matrix", "Матрица"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setView(id)}
            className={`rounded-md px-3 py-1 text-sm ${view === id ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100"}`}
          >
            {label}
          </button>
        ))}
        {canEdit && gridView ? (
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
              columns={activeColumns}
              catalog={catalog}
              onClose={() => setColumnsOpen(false)}
              onChange={(next) => void saveColumnList(next)}
            />
          </div>
        ) : null}
      </div>
      {error ? <div className="bg-red-50 px-3 py-1 text-sm text-red-700">{error}</div> : null}
      <div className="min-h-0 flex-1">
        {view === "gantt" ? (
          <GanttChart {...gridProps} dependencies={dependencies} columns={columns.gantt} storageKey={`planner-gantt:${storageUser || "local"}:${projectId}`} />
        ) : null}
        {view === "calendar" ? <MonthCalendar tasks={items} /> : null}
        {view === "list" ? <TaskSheet {...gridProps} columns={columns.list} /> : null}
        {view === "matrix" ? (
          <EisenhowerMatrix tasks={items} canEdit={canEdit} onClassify={(id, urgent, important) => void onFlags(id, { urgent, important })} />
        ) : null}
      </div>
      {canEdit && selected.size > 0 && gridView ? (
        <SelectionBar
          count={selected.size}
          tasks={items}
          selected={selected}
          users={users}
          teams={teams}
          nav={nav}
          projectId={projectId}
          onClear={() => setSelected(new Set())}
          onStatus={(status) => void onBulkStatus(status)}
          onAssignee={(assignee) => void onBulkAssignee(assignee)}
          onMove={(targetProjectId, parentId) => void onBulkMove(targetProjectId, parentId)}
          onKind={(kind) => void onBulkKind(kind)}
          onDelete={() => void onBulkDelete()}
        />
      ) : null}
    </div>
  );
}

function structureStamp(tasks: { id: string; parentId: string | null; sortOrder: number }[]) {
  return tasks
    .map((task) => `${task.id}:${task.parentId ?? ""}:${task.sortOrder}`)
    .sort()
    .join("|");
}
