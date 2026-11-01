"use client";

import Link from "next/link";
import { PlusMenu } from "@/components/add-task-control";
import { StatusDot } from "@/components/status-dot";
import type { TaskNode } from "@/lib/tree";

export function TaskNameCell({
  row,
  collapsed,
  onToggle,
  onAdd,
  canEdit,
  selected = false,
  onGripPointerDown,
  onToggleSelect,
}: {
  row: TaskNode;
  collapsed: boolean;
  onToggle: () => void;
  onAdd: (kind: "task" | "milestone") => void;
  canEdit: boolean;
  selected?: boolean;
  onGripPointerDown?: (event: React.PointerEvent<HTMLButtonElement>) => void;
  onToggleSelect?: (event: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <span className="flex min-w-0 flex-1 items-center">
      {canEdit ? (
        <span
          className={`flex w-8 shrink-0 items-center gap-1 ${
            selected ? "opacity-100" : "pointer-events-none opacity-0 group-hover/row:pointer-events-auto group-hover/row:opacity-100"
          }`}
        >
          <button
            type="button"
            aria-label="Перетащить"
            title="Перетащить"
            onPointerDown={onGripPointerDown}
            style={{ cursor: "grab" }}
            className="flex h-4 w-3 shrink-0 items-center justify-center text-stone-400 hover:text-stone-700"
          >
            <svg viewBox="0 0 10 16" className="h-3.5 w-2.5" aria-hidden>
              <circle cx="2.5" cy="2.5" r="1.15" fill="currentColor" />
              <circle cx="7.5" cy="2.5" r="1.15" fill="currentColor" />
              <circle cx="2.5" cy="8" r="1.15" fill="currentColor" />
              <circle cx="7.5" cy="8" r="1.15" fill="currentColor" />
              <circle cx="2.5" cy="13.5" r="1.15" fill="currentColor" />
              <circle cx="7.5" cy="13.5" r="1.15" fill="currentColor" />
            </svg>
          </button>
          <button
            type="button"
            aria-label={selected ? "Снять выбор" : "Выбрать"}
            aria-pressed={selected}
            title="Выбрать"
            onClick={onToggleSelect}
            className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border ${
              selected ? "border-stone-900 bg-stone-900 text-white" : "border-stone-400 bg-white"
            }`}
          >
            {selected ? (
              <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" aria-hidden>
                <path d="M2.2 6.2 4.6 8.6 9.8 3.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            ) : null}
          </button>
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 items-center gap-1" style={{ marginLeft: row.depth * 16 }}>
      {row.children.length > 0 ? (
        <button type="button" onClick={onToggle} className="w-4 shrink-0 text-stone-500" aria-label="Свернуть">
          {collapsed ? "▸" : "▾"}
        </button>
      ) : (
        <span className="w-4 shrink-0" />
      )}
      <StatusDot status={row.status} color={row.statusColor} />
      <Link href={`/tasks/${row.id}`} className="min-w-0 truncate hover:underline">
        {row.name}
      </Link>
      {canEdit ? <PlusMenu label="Добавить Task или Milestone" onCreate={onAdd} /> : null}
      </span>
    </span>
  );
}
