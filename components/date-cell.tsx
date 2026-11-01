"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { formatRu } from "@/lib/dates";

const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

export function DateCell({ value, onPick }: { value: string | null; onPick: (iso: string | null) => void }) {
  const [open, setOpen] = useState<{ x: number; y: number } | null>(null);

  return (
    <>
      <button
        type="button"
        className="w-full truncate text-center hover:underline"
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const height = 280;
          const y = rect.bottom + 4 + height > window.innerHeight ? Math.max(8, rect.top - height) : rect.bottom + 4;
          setOpen({ x: Math.max(8, Math.min(rect.left, window.innerWidth - 248)), y });
        }}
      >
        {value ? formatRu(value) : "—"}
      </button>
      {open ? <CalendarPopover value={value} x={open.x} y={open.y} onClose={() => setOpen(null)} onPick={onPick} /> : null}
    </>
  );
}

function CalendarPopover({
  value,
  x,
  y,
  onClose,
  onPick,
}: {
  value: string | null;
  x: number;
  y: number;
  onClose: () => void;
  onPick: (iso: string | null) => void;
}) {
  const initial = value ? parseIso(value) : new Date();
  const [cursor, setCursor] = useState({ year: initial.getFullYear(), month: initial.getMonth() });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    function onPointer(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-date-popover]")) return;
      onClose();
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointer);
    };
  }, [onClose]);

  const title = new Intl.DateTimeFormat("ru", { month: "long", year: "numeric" }).format(new Date(cursor.year, cursor.month, 1));
  const cells = monthCells(cursor.year, cursor.month);

  function shift(delta: number) {
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
  }

  const popover = (
    <div data-date-popover className="fixed z-[80] w-60 rounded-md border border-stone-200 bg-white p-2 shadow-lg" style={{ left: x, top: y }}>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} className="rounded px-2 py-1 text-sm hover:bg-stone-100">
          ←
        </button>
        <div className="text-sm font-medium capitalize">{title}</div>
        <button type="button" onClick={() => shift(1)} className="rounded px-2 py-1 text-sm hover:bg-stone-100">
          →
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] text-stone-400">
        {WEEKDAYS.map((day) => (
          <div key={day} className="py-1">
            {day}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((day, index) => {
          if (!day) return <span key={index} />;
          const iso = toIso(cursor.year, cursor.month, day);
          const selected = iso === value;
          return (
            <button
              key={iso}
              type="button"
              onClick={() => {
                onPick(iso);
                onClose();
              }}
              className={`rounded py-1 text-sm hover:bg-stone-100 ${selected ? "bg-stone-900 text-white hover:bg-stone-800" : ""}`}
            >
              {day}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => {
          onPick(null);
          onClose();
        }}
        className="mt-1 w-full rounded px-2 py-1 text-left text-xs text-stone-500 hover:bg-stone-100"
      >
        Очистить
      </button>
    </div>
  );

  return createPortal(popover, document.body);
}

function parseIso(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function toIso(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function monthCells(year: number, month: number): (number | null)[] {
  const first = new Date(year, month, 1);
  const pad = (first.getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < pad; i += 1) cells.push(null);
  for (let day = 1; day <= count; day += 1) cells.push(day);
  return cells;
}
