"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DateCell } from "@/components/date-cell";
import { TaskNameCell } from "@/components/task-name-cell";
import { daysBetween, datesAfterPick, formatDays, formatRu, formatWorkDays, monthEnd, monthLabel, monthStart, shiftDate, todayIso } from "@/lib/dates";
import { dayDelta, dragUpdates, limitedDragDays, type DragMode } from "@/lib/gantt-drag";
import { buildForest, descendantLeaves, flatten, formatWorkDaysSpent, type TaskNode } from "@/lib/tree";
import { COLUMN_LABELS, type Dependency, type ScheduleUpdate, type TaskRecord } from "@/lib/types";
import { NameResizeHandle } from "@/components/name-resize-handle";
import { FlagSelect } from "@/components/flag-picker";
import { StatusBadge } from "@/components/status-badge";
import { importantLabel, urgentLabel } from "@/lib/eisenhower";
import { StatusPicker } from "@/components/status-picker";
import { useRowDrag } from "@/components/use-row-drag";
import { useStoredGanttView } from "@/components/use-stored-gantt-view";
import { columnWidth, type ColumnWidths } from "@/lib/column-width";
import type { GanttZoom } from "@/lib/gantt-view";
import { statusPaint } from "@/lib/status";
import type { Marker } from "@/lib/placement";

const ROW_H = 28;
const HEADER_H = 36;

type Drag =
  | { mode: "move"; ids: string[]; days: number }
  | { mode: "resize"; id: string; edge: "start" | "end"; days: number };

export function GanttChart({
  tasks,
  dependencies,
  columns,
  collapsed,
  setCollapsed,
  onSchedule,
  onAdd,
  onStatus,
  onFlag,
  canEdit,
  nameWidth,
  widths = {},
  onNameWidth,
  onColumnWidth,
  selected,
  onSelect,
  onPlace,
  storageKey,
}: {
  tasks: TaskRecord[];
  dependencies: Dependency[];
  columns: string[];
  collapsed: Set<string>;
  setCollapsed: React.Dispatch<React.SetStateAction<Set<string>>>;
  onSchedule: (updates: ScheduleUpdate[]) => void;
  onAdd: (parentId: string, kind: "task" | "milestone") => void;
  onStatus: (id: string, status: string) => void;
  onFlag: (id: string, field: "urgent" | "important", value: boolean) => void;
  canEdit: boolean;
  nameWidth: number;
  widths?: ColumnWidths;
  onNameWidth: (width: number) => void;
  onColumnWidth?: (key: string, width: number) => void;
  selected: Set<string>;
  onSelect: (id: string, shift: boolean, visibleIds: string[]) => void;
  onPlace: (ids: string[], parentId: string | null, beforeId: string | null) => void;
  storageKey: string;
}) {
  const forest = useMemo(() => buildForest(tasks), [tasks]);
  const widthOf = (key: string) => columnWidth(key, nameWidth, widths);
  const [ganttView, setGanttView] = useStoredGanttView(storageKey);
  const zoom = ganttView.zoom;
  const customStart = ganttView.customStart;
  const customEnd = ganttView.customEnd;
  const [viewport, setViewport] = useState(1100);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [fitScale, setFitScale] = useState(0);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    mode: DragMode;
    ids: string[];
    originX: number;
    dayWidth: number;
    leaves: TaskNode[];
    pointerId: number;
    cleanup: () => void;
  } | null>(null);

  const rows = useMemo(() => flatten(forest, collapsed), [forest, collapsed]);
  const { marker, onGripPointerDown } = useRowDrag({ enabled: canEdit, rows, tasks, selected, onSelect, onPlace });
  const today = todayIso();

  const autoRange = useMemo(() => {
    const dates = rows.flatMap((row) => [row.rollupStart, row.rollupEnd]).filter((value): value is string => Boolean(value));
    dates.push(today);
    const sorted = [...dates].sort();
    const start = monthStart(shiftDate(sorted[0], -7));
    const end = monthEnd(shiftDate(sorted.at(-1) ?? today, 14));
    return { start, end, days: daysBetween(start, end) + 1 };
  }, [rows, today]);

  const range = useMemo(() => {
    if (zoom === "custom" && customStart && customEnd) {
      const start = customStart <= customEnd ? customStart : customEnd;
      const end = customStart <= customEnd ? customEnd : customStart;
      return { start, end, days: daysBetween(start, end) + 1 };
    }
    return autoRange;
  }, [autoRange, customEnd, customStart, zoom]);

  useEffect(() => {
    if (zoom !== "custom" || (customStart && customEnd)) return;
    setGanttView((current) => ({
      zoom: "custom",
      customStart: current.customStart ?? autoRange.start,
      customEnd: current.customEnd ?? autoRange.end,
    }));
  }, [autoRange.end, autoRange.start, customEnd, customStart, setGanttView, zoom]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const measure = () => setViewport(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const leftWidth = columns.reduce((sum, key) => sum + widthOf(key), 0);
  const timelineViewport = Math.max(320, viewport - leftWidth);
  const autoRangeRef = useRef(autoRange);
  autoRangeRef.current = autoRange;
  const fitDayWidth = useMemo(() => {
    void fitScale;
    return Math.max(2.4, timelineViewport / Math.max(1, autoRangeRef.current.days));
  }, [fitScale, timelineViewport]);
  const dayWidth = zoom === "month" ? 16 : zoom === "fit" ? fitDayWidth : Math.max(2.4, timelineViewport / range.days);
  const timelineWidth = Math.max(timelineViewport, range.days * dayWidth);

  const months = useMemo(() => {
    const chunks: { key: string; label: string; days: number }[] = [];
    let cursor = range.start;
    while (cursor <= range.end) {
      const end = monthEnd(cursor);
      const chunkEnd = end < range.end ? end : range.end;
      chunks.push({
        key: cursor,
        label: monthLabel(cursor),
        days: daysBetween(cursor, chunkEnd) + 1,
      });
      cursor = shiftDate(chunkEnd, 1);
    }
    return chunks;
  }, [range.end, range.start]);

  const rowIndex = new Map(rows.map((row, index) => [row.id, index]));

  function xOf(iso: string) {
    return daysBetween(range.start, iso) * dayWidth;
  }

  function toggle(id: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function finishDrag(clientX: number | null) {
    const current = dragRef.current;
    if (!current) return;
    current.cleanup();
    dragRef.current = null;
    setDrag(null);
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    if (clientX == null) return;
    const raw = dayDelta(clientX - current.originX, current.dayWidth);
    const days = current.mode === "move" ? raw : limitedDragDays(current.leaves[0], raw, current.mode);
    const updates = dragUpdates(current.leaves, days, current.mode);
    if (updates.length > 0) onSchedule(updates);
  }

  function beginDrag(event: React.PointerEvent<HTMLElement>, node: TaskNode, mode: DragMode) {
    if (!canEdit || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    finishDrag(null);
    const leaves = (node.children.length && mode === "move" ? descendantLeaves(node) : [node]).filter(
      (leaf) => leaf.startDate || leaf.endDate,
    );
    if (leaves.length === 0) return;
    const visualIds = mode === "move" ? collectIds(node) : [node.id];
    const pointerId = event.pointerId;
    const originX = event.clientX;
    const onMove = (next: PointerEvent) => {
      const current = dragRef.current;
      if (!current || next.pointerId !== pointerId) return;
      const raw = dayDelta(next.clientX - current.originX, current.dayWidth);
      const days = current.mode === "move" ? raw : limitedDragDays(current.leaves[0], raw, current.mode);
      setDrag((prev) => {
        if (prev && prev.days === days) return prev;
        return current.mode === "move"
          ? { mode: "move", ids: current.ids, days }
          : { mode: "resize", id: current.ids[0], edge: current.mode, days };
      });
    };
    const onUp = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      finishDrag(next.clientX);
    };
    const onCancel = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      finishDrag(null);
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    try {
      event.currentTarget.setPointerCapture(pointerId);
    } catch {
      // Window listeners keep the drag alive if capture is unavailable.
    }
    dragRef.current = {
      mode,
      ids: visualIds,
      originX,
      dayWidth,
      leaves,
      pointerId,
      cleanup,
    };
    document.body.style.cursor = mode === "move" ? "grabbing" : "ew-resize";
    document.body.style.userSelect = "none";
    setDrag(mode === "move" ? { mode, ids: visualIds, days: 0 } : { mode: "resize", id: node.id, edge: mode, days: 0 });
  }

  useEffect(() => {
    return () => {
      dragRef.current?.cleanup();
      dragRef.current = null;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, []);

  function scrollToday() {
    const el = scrollerRef.current;
    if (!el) return;
    const x = leftWidth + xOf(today);
    el.scrollLeft = Math.max(0, x - el.clientWidth * 0.7);
  }

  function setZoom(next: GanttZoom) {
    setGanttView((current) => ({ ...current, zoom: next }));
    if (next === "fit") setFitScale((current) => current + 1);
  }

  function openCustom() {
    setGanttView((current) => ({
      zoom: "custom",
      customStart: current.customStart ?? autoRange.start,
      customEnd: current.customEnd ?? autoRange.end,
    }));
  }

  function pickCustomStart(iso: string | null) {
    if (!iso) return;
    setGanttView((current) => ({
      ...current,
      customStart: iso,
      customEnd: current.customEnd && iso > current.customEnd ? iso : current.customEnd,
    }));
  }

  function pickCustomEnd(iso: string | null) {
    if (!iso) return;
    setGanttView((current) => ({
      ...current,
      customEnd: iso,
      customStart: current.customStart && iso < current.customStart ? iso : current.customStart,
    }));
  }

  return (
    <div className="isolate flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-stone-200 bg-white px-3 py-2">
        <button type="button" onClick={scrollToday} className="rounded-md border border-stone-300 px-2 py-1 text-sm hover:bg-stone-50">
          Сегодня
        </button>
        <div className="flex overflow-hidden rounded-md border border-stone-300 text-sm">
          <button
            type="button"
            onClick={() => setZoom("fit")}
            className={`px-2 py-1 ${zoom === "fit" ? "bg-stone-900 text-white" : "bg-white"}`}
          >
            Весь срок
          </button>
          <button
            type="button"
            onClick={() => setZoom("month")}
            className={`border-l border-stone-300 px-2 py-1 ${zoom === "month" ? "bg-stone-900 text-white" : "bg-white"}`}
          >
            Месяц
          </button>
          <button
            type="button"
            onClick={openCustom}
            className={`border-l border-stone-300 px-2 py-1 ${zoom === "custom" ? "bg-stone-900 text-white" : "bg-white"}`}
          >
            Custom
          </button>
        </div>
        {zoom === "custom" ? (
          <div className="flex items-center gap-1 text-sm">
            <div className="w-[92px] rounded-md border border-stone-300 px-1 py-0.5">
              <DateCell value={customStart} onPick={pickCustomStart} />
            </div>
            <span className="text-stone-400">—</span>
            <div className="w-[92px] rounded-md border border-stone-300 px-1 py-0.5">
              <DateCell value={customEnd} onPick={pickCustomEnd} />
            </div>
          </div>
        ) : null}
      </div>
      <div ref={scrollerRef} className="relative z-0 isolate min-h-0 flex-1 overflow-auto bg-white">
        <div className="min-w-full" style={{ width: leftWidth + timelineWidth }}>
          <div className="flex" style={{ height: HEADER_H }}>
            <div className="sticky left-0 z-20 flex shrink-0 border-b border-r border-stone-200 bg-stone-100 text-xs font-medium text-stone-600" style={{ width: leftWidth }}>
              {columns.map((key) => (
                <div key={key} className={`relative flex items-center overflow-hidden border-r border-stone-200 ${key === "name" ? "px-2" : "px-1"} ${centeredColumn(key) ? "justify-center text-center" : ""}`} style={{ width: widthOf(key) }}>
                  <span className="truncate">{COLUMN_LABELS[key] ?? key.replace(/^cf:/, "")}</span>
                </div>
              ))}
            </div>
            <div className="flex border-b border-stone-200 bg-stone-100 text-xs text-stone-600" style={{ width: timelineWidth }}>
              {months.map((month) => (
                <div key={month.key} className="flex items-center border-l border-stone-200 px-1" style={{ width: month.days * dayWidth }}>
                  {month.label}
                </div>
              ))}
            </div>
          </div>
          <div className="relative z-30">
            <div className="pointer-events-none sticky left-0 z-40 h-0" style={{ width: leftWidth }}>
              {columns.map((key, index) => {
                const edge = columns.slice(0, index + 1).reduce((sum, item) => sum + widthOf(item), 0);
                return (
                  <NameResizeHandle
                    key={key}
                    column={key}
                    label={COLUMN_LABELS[key] ?? key.replace(/^cf:/, "")}
                    width={widthOf(key)}
                    onWidth={(width) => (onColumnWidth ? onColumnWidth(key, width) : key === "name" ? onNameWidth(width) : undefined)}
                    className="pointer-events-auto absolute w-1.5 -translate-x-1/2 cursor-col-resize hover:bg-stone-400"
                    style={{ left: edge, top: -HEADER_H, height: HEADER_H + rows.length * ROW_H }}
                  />
                );
              })}
            </div>
            {rows.map((row) => {
              const offset =
                drag?.mode === "move" && drag.ids.includes(row.id)
                  ? drag.days * dayWidth
                  : drag?.mode === "resize" && drag.id === row.id && drag.edge === "start"
                    ? drag.days * dayWidth
                    : 0;
              const resize =
                drag?.mode === "resize" && drag.id === row.id ? (drag.edge === "end" ? drag.days * dayWidth : -drag.days * dayWidth) : 0;
              const mark = markerClass(marker, row.id);
              return (
                <div key={row.id} data-task-row={row.id} className="group/row flex" style={{ height: ROW_H }}>
                  <div className={`sticky left-0 z-20 flex shrink-0 border-b border-r border-stone-200 bg-white text-sm group-hover/row:bg-stone-50 ${mark}`} style={{ width: leftWidth }}>
                    {columns.map((key) => (
                      <div
                        key={key}
                        className={`flex min-w-0 items-center border-r border-stone-100 ${key === "name" ? "overflow-hidden px-2" : "overflow-visible px-1"} ${centeredColumn(key) ? "justify-center text-center" : ""}`}
                        style={{ width: widthOf(key) }}
                      >
                        {key === "name" ? (
                          <TaskNameCell row={row} collapsed={collapsed.has(row.id)} onToggle={() => toggle(row.id)} onAdd={(kind) => onAdd(row.id, kind)} canEdit={canEdit} selected={selected.has(row.id)} onGripPointerDown={(event) => onGripPointerDown(event, row.id)} onToggleSelect={(event) => onSelect(row.id, event.shiftKey, rows.map((item) => item.id))} />
                        ) : key === "status" ? (
                          canEdit ? (
                            <StatusPicker status={row.status} color={row.statusColor} onChange={(status) => onStatus(row.id, status)} />
                          ) : (
                            <StatusBadge status={row.status} color={row.statusColor} />
                          )
                        ) : key === "urgent" || key === "important" ? (
                          <FlagSelect
                            value={key === "urgent" ? row.urgent : row.important}
                            yes={key === "urgent" ? "Срочная" : "Важная"}
                            no={key === "urgent" ? "Не срочная" : "Не важная"}
                            canEdit={canEdit}
                            onChange={(value) => onFlag(row.id, key, value)}
                          />
                        ) : key === "start" || key === "end" ? (
                          <DateValue row={row} field={key} onSchedule={onSchedule} canEdit={canEdit} />
                        ) : (
                          <span className="truncate">{cellText(row, key)}</span>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className={`relative z-0 overflow-hidden border-b border-stone-100 group-hover/row:bg-stone-50 ${mark}`} style={{ width: timelineWidth }}>
                    {row.rollupStart && row.rollupEnd ? (
                      <VisibleBar
                        row={row}
                        start={row.rollupStart}
                        end={row.rollupEnd}
                        rangeStart={range.start}
                        rangeEnd={range.end}
                        xOf={xOf}
                        dayWidth={dayWidth}
                        offset={offset}
                        resize={resize}
                        onPointerDown={(event) => beginDrag(event, row, "move")}
                        onResizeDown={(event, edge) => beginDrag(event, row, edge)}
                        dragging={Boolean(drag)}
                        canEdit={canEdit}
                      />
                    ) : null}
                  </div>
                </div>
              );
            })}
            {today >= range.start && today <= range.end ? (
              <div className="pointer-events-none absolute z-10 w-px bg-red-500" style={{ left: leftWidth + xOf(today), top: 0, height: rows.length * ROW_H }} />
            ) : null}
            <svg className="pointer-events-none absolute z-10 overflow-hidden" style={{ left: leftWidth, top: 0, width: timelineWidth, height: rows.length * ROW_H }}>
              {dependencies.map((link) => {
                const from = rows.find((row) => row.id === link.predecessorId);
                const to = rows.find((row) => row.id === link.successorId);
                const fromIndex = rowIndex.get(link.predecessorId);
                const toIndex = rowIndex.get(link.successorId);
                if (!from?.rollupEnd || !to?.rollupStart || fromIndex == null || toIndex == null) return null;
                if (from.rollupEnd < range.start || to.rollupStart > range.end) return null;
                const x1 = xOf(from.rollupEnd) + dayWidth;
                const x2 = xOf(to.rollupStart);
                const y1 = fromIndex * ROW_H + ROW_H / 2;
                const y2 = toIndex * ROW_H + ROW_H / 2;
                const mid = x1 + 12;
                return (
                  <path
                    key={`${link.predecessorId}-${link.successorId}`}
                    d={`M ${x1} ${y1} H ${mid} V ${y2} H ${x2}`}
                    fill="none"
                    stroke="#78716c"
                    strokeWidth="1.25"
                  />
                );
              })}
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}

function VisibleBar({
  row,
  start,
  end,
  rangeStart,
  rangeEnd,
  xOf,
  dayWidth,
  offset,
  resize,
  onPointerDown,
  onResizeDown,
  dragging,
  canEdit,
}: {
  row: TaskNode;
  start: string;
  end: string;
  rangeStart: string;
  rangeEnd: string;
  xOf: (iso: string) => number;
  dayWidth: number;
  offset: number;
  resize: number;
  onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
  onResizeDown: (event: React.PointerEvent<HTMLElement>, edge: "start" | "end") => void;
  dragging: boolean;
  canEdit: boolean;
}) {
  if (end < rangeStart || start > rangeEnd) return null;
  const clippedStart = start < rangeStart ? rangeStart : start;
  const clippedEnd = end > rangeEnd ? rangeEnd : end;
  const left = xOf(clippedStart) + offset;
  const width = Math.max(dayWidth, (daysBetween(clippedStart, clippedEnd) + 1) * dayWidth + resize);
  return (
    <Bar
      row={row}
      left={left}
      width={width}
      onPointerDown={onPointerDown}
      onResizeDown={onResizeDown}
      dragging={dragging}
      canEdit={canEdit}
    />
  );
}

function Bar({
  row,
  left,
  width,
  onPointerDown,
  onResizeDown,
  dragging,
  canEdit,
}: {
  row: TaskNode;
  left: number;
  width: number;
  onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
  onResizeDown: (event: React.PointerEvent<HTMLElement>, edge: "start" | "end") => void;
  dragging: boolean;
  canEdit: boolean;
}) {
  const summary = row.children.length > 0;
  const color = statusPaint(row.status, row.statusColor).color;
  const showStartHandle = canEdit && !summary && width >= 28;
  if (row.kind === "milestone") {
    return (
      <button
        type="button"
        title={dragging ? undefined : row.name}
        onPointerDown={onPointerDown}
        className={`absolute top-1/2 z-[1] h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-white ${canEdit ? "cursor-grab touch-none select-none" : ""}`}
        style={{ left, background: color }}
      />
    );
  }
  return (
    <div
      title={dragging ? undefined : row.name}
      onPointerDown={onPointerDown}
      className={`absolute top-1/2 z-[1] -translate-y-1/2 rounded-sm ${canEdit ? "cursor-grab touch-none select-none" : ""} ${summary ? "h-2" : "h-5"}`}
      style={{ left, width, background: color, border: summary ? `1px solid ${color}` : undefined }}
    >
      {!summary && width > 72 ? <span className="pointer-events-none block truncate px-1 text-[11px] leading-5 text-white">{row.name}</span> : null}
      {showStartHandle ? (
        <span
          onPointerDown={(event) => onResizeDown(event, "start")}
          className="absolute bottom-0 left-0 top-0 z-10 w-2 cursor-ew-resize"
        />
      ) : null}
      {canEdit && !summary ? (
        <span
          onPointerDown={(event) => onResizeDown(event, "end")}
          className="absolute bottom-0 right-0 top-0 z-10 w-2 cursor-ew-resize"
        />
      ) : null}
    </div>
  );
}

function DateValue({
  row,
  field,
  onSchedule,
  canEdit,
}: {
  row: TaskNode;
  field: "start" | "end";
  onSchedule: (updates: ScheduleUpdate[]) => void;
  canEdit: boolean;
}) {
  const shown = row.children.length > 0 ? (field === "start" ? row.rollupStart : row.rollupEnd) : row.kind === "milestone" ? row.startDate || row.endDate : field === "start" ? row.startDate : row.endDate;
  if (!canEdit || row.children.length > 0) return <span className="truncate">{formatRu(shown)}</span>;
  return (
    <DateCell
      value={shown}
      onPick={(iso) => {
        const next = datesAfterPick(row, field, iso);
        if (next) onSchedule([{ id: row.id, ...next }]);
      }}
    />
  );
}

function cellText(row: TaskNode, key: string): string {
  if (key === "start") return formatRu(row.rollupStart);
  if (key === "end") return formatRu(row.rollupEnd);
  if (key === "days") return formatDays(row.rollupStart, row.rollupEnd);
  if (key === "workdays") return formatWorkDays(row.rollupStart, row.rollupEnd);
  if (key === "wdspent") return formatWorkDaysSpent(row);
  if (key === "status") return row.status ?? "";
  if (key === "priority") return row.priority ?? "";
  if (key === "urgent") return urgentLabel(row.urgent);
  if (key === "important") return importantLabel(row.important);
  if (key === "tags") return row.tags.join(", ");
  if (key === "assignees") return row.assignees.map((person) => person.name).join(", ");
  if (key === "estimate") return row.timeEstimateMinutes == null ? "" : `${Math.round(row.timeEstimateMinutes / 60)} ч`;
  if (key.startsWith("cf:")) return row.customFields[key.slice(3)] ?? "";
  return "";
}

function centeredColumn(key: string) {
  return key === "start" || key === "end" || key === "days" || key === "workdays" || key === "wdspent" || key === "status" || key === "urgent" || key === "important";
}

function markerClass(marker: Marker | null, id: string) {
  if (!marker || marker.rowId !== id) return "";
  return marker.edge === "top" ? "shadow-[inset_0_2px_0_0_#1c1917]" : "shadow-[inset_0_-2px_0_0_#1c1917]";
}

function collectIds(node: TaskNode): string[] {
  return [node.id, ...node.children.flatMap(collectIds)];
}
