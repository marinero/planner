"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { buildForest, flatten } from "@/lib/tree";
import { statusPaint } from "@/lib/status";
import type { TaskRecord } from "@/lib/types";

const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

export function MonthCalendar({ tasks }: { tasks: TaskRecord[] }) {
  const today = new Date();
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const leaves = useMemo(
    () => flatten(buildForest(tasks), new Set()).filter((task) => task.children.length === 0 && task.rollupStart && task.rollupEnd),
    [tasks],
  );

  const cells = monthCells(cursor.year, cursor.month);
  const title = new Intl.DateTimeFormat("ru", { month: "long", year: "numeric" }).format(new Date(cursor.year, cursor.month, 1));

  function shift(delta: number) {
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
  }

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center gap-2 border-b border-stone-200 px-3 py-2">
        <button type="button" onClick={() => shift(-1)} className="rounded-md border border-stone-300 px-2 py-1 text-sm">
          ←
        </button>
        <button type="button" onClick={() => shift(1)} className="rounded-md border border-stone-300 px-2 py-1 text-sm">
          →
        </button>
        <div className="text-sm font-medium capitalize">{title}</div>
      </div>
      <div className="grid grid-cols-7 border-b border-stone-200 text-center text-xs text-stone-500">
        {WEEKDAYS.map((day) => (
          <div key={day} className="py-2">
            {day}
          </div>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-7 overflow-auto">
        {cells.map((day, index) => {
          const iso = day ? isoFromLocal(day) : "";
          const active = day
            ? leaves.filter((task) => task.rollupStart! <= iso && task.rollupEnd! >= iso)
            : [];
          const isToday = day ? iso === isoFromLocal(today) : false;
          return (
            <div key={index} className={`min-h-24 border-b border-r border-stone-100 p-1 ${day ? "bg-white" : "bg-stone-50"}`}>
              {day ? (
                <>
                  <div className={`mb-1 text-xs ${isToday ? "font-semibold text-red-600" : "text-stone-500"}`}>{day.getDate()}</div>
                  <div className="space-y-1">
                    {active.slice(0, 3).map((task) => (
                      <Link
                        key={task.id}
                        href={`/tasks/${task.id}`}
                        className="block truncate rounded px-1 text-[11px] leading-5 text-white"
                        style={{ background: statusPaint(task.status, task.statusColor).color }}
                      >
                        {task.name}
                      </Link>
                    ))}
                    {active.length > 3 ? <div className="text-[11px] text-stone-500">+{active.length - 3}</div> : null}
                  </div>
                </>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function monthCells(year: number, month: number): (Date | null)[] {
  const first = new Date(year, month, 1);
  const pad = (first.getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < pad; i += 1) cells.push(null);
  for (let day = 1; day <= count; day += 1) cells.push(new Date(year, month, day));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function isoFromLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
