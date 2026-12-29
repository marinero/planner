"use client";

import { useMemo } from "react";
import { DateCell } from "@/components/date-cell";
import { TaskNameCell } from "@/components/task-name-cell";
import { datesAfterPick, formatDays, formatRu, formatWorkDays } from "@/lib/dates";
import { buildForest, flatten, formatWorkDaysSpent, type TaskNode } from "@/lib/tree";
import { COLUMN_LABELS, type ScheduleUpdate, type TaskRecord } from "@/lib/types";
import { NameResizeHandle } from "@/components/name-resize-handle";
import { FlagSelect } from "@/components/flag-picker";
import { StatusBadge } from "@/components/status-badge";
import { importantLabel, urgentLabel } from "@/lib/eisenhower";
import { StatusPicker } from "@/components/status-picker";
import { useRowDrag } from "@/components/use-row-drag";
import { columnWidth, type ColumnWidths } from "@/lib/column-width";
import type { Marker } from "@/lib/placement";

export function TaskSheet({
  tasks,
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
}: {
  tasks: TaskRecord[];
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
}) {
  const forest = useMemo(() => buildForest(tasks), [tasks]);
  const widthOf = (key: string) => columnWidth(key, nameWidth, widths);
  const rows = flatten(forest, collapsed);
  const { marker, onGripPointerDown } = useRowDrag({ enabled: canEdit, rows, tasks, selected, onSelect, onPlace });

  return (
    <div className="relative z-0 isolate h-full overflow-auto bg-white">
      <table
        className="border-collapse text-sm"
        style={{ width: columns.reduce((sum, key) => sum + widthOf(key), 0), tableLayout: "fixed" }}
      >
        <thead className="sticky top-0 z-10 bg-stone-100 text-left text-xs text-stone-600">
          <tr>
            {columns.map((key) => (
              <th
                key={key}
                className={`relative border-b border-stone-200 py-2 font-medium ${key === "name" ? "px-2 text-left" : "px-1"} ${centeredColumn(key) ? "text-center" : ""}`}
                style={{ width: widthOf(key), minWidth: widthOf(key) }}
              >
                {COLUMN_LABELS[key] ?? key.replace(/^cf:/, "")}
                <NameResizeHandle
                  column={key}
                  label={COLUMN_LABELS[key] ?? key.replace(/^cf:/, "")}
                  width={widthOf(key)}
                  onWidth={(width) => (onColumnWidth ? onColumnWidth(key, width) : key === "name" ? onNameWidth(width) : undefined)}
                  className="absolute bottom-0 right-0 top-0 z-20 w-1.5 translate-x-1/2 cursor-col-resize hover:bg-stone-400"
                />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} data-task-row={row.id} className={`group/row border-b border-stone-100 hover:bg-stone-50 ${markerClass(marker, row.id)}`}>
              {columns.map((key) => (
                <td
                  key={key}
                  className={`py-1 ${key === "name" ? "overflow-hidden px-2" : "px-1"} ${centeredColumn(key) ? "text-center" : ""}`}
                  style={{
                    width: widthOf(key),
                    maxWidth: widthOf(key),
                  }}
                >
                  {key === "name" ? (
                    <TaskNameCell row={row} collapsed={collapsed.has(row.id)} onToggle={() => toggle(row.id, setCollapsed)} onAdd={(kind) => onAdd(row.id, kind)} canEdit={canEdit} selected={selected.has(row.id)} onGripPointerDown={(event) => onGripPointerDown(event, row.id)} onToggleSelect={(event) => onSelect(row.id, event.shiftKey, rows.map((item) => item.id))} />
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
                    <SheetDate row={row} field={key} onSchedule={onSchedule} canEdit={canEdit} />
                  ) : (
                    cellText(row, key)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SheetDate({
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
  if (!canEdit || row.children.length > 0) return formatRu(shown);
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

function centeredColumn(key: string) {
  return key === "start" || key === "end" || key === "days" || key === "workdays" || key === "wdspent" || key === "status" || key === "urgent" || key === "important";
}

function markerClass(marker: Marker | null, id: string) {
  if (!marker || marker.rowId !== id) return "";
  return marker.edge === "top" ? "shadow-[inset_0_2px_0_0_#1c1917]" : "shadow-[inset_0_-2px_0_0_#1c1917]";
}

function toggle(id: string, setCollapsed: React.Dispatch<React.SetStateAction<Set<string>>>) {
  setCollapsed((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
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
