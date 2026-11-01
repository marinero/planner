"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { StatusBadge } from "@/components/status-badge";
import { PLAN_STATUSES, statusPaint } from "@/lib/status";

export function StatusPicker({
  status,
  color,
  onChange,
}: {
  status: string | null;
  color?: string | null;
  onChange: (status: string) => void;
}) {
  const [open, setOpen] = useState<{ x: number; y: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      const target = event.target as Node;
      if (ref.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(null);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(null);
    }
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="inline-block">
      <button
        type="button"
        onClick={(event) => {
          if (open) {
            setOpen(null);
            return;
          }
          const rect = event.currentTarget.getBoundingClientRect();
          const height = 180;
          const y = rect.bottom + 4 + height > window.innerHeight ? Math.max(8, rect.top - height - 4) : rect.bottom + 4;
          setOpen({ x: Math.max(8, Math.min(rect.left, window.innerWidth - 168)), y });
        }}
        className="rounded hover:opacity-80"
      >
        {status?.trim() ? <StatusBadge status={status} color={color} /> : <span className="text-stone-400">—</span>}
      </button>
      {open
        ? createPortal(
            <div ref={menuRef} className="fixed z-[80] w-40 rounded-md border border-stone-200 bg-white p-1 shadow-lg" style={{ left: open.x, top: open.y }}>
              {PLAN_STATUSES.map((value) => {
                const paint = statusPaint(value);
                return (
                  <button
                    key={value}
                    type="button"
                    className="flex w-full rounded px-1 py-1 hover:bg-stone-100"
                    onClick={() => {
                      setOpen(null);
                      onChange(value);
                    }}
                  >
                    <StatusBadge status={paint.status} color={paint.color} />
                  </button>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
