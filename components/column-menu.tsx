"use client";

import { useEffect, useRef, useState } from "react";
import { COLUMN_LABELS } from "@/lib/types";

export function ColumnMenu({
  open,
  columns,
  catalog,
  onClose,
  onChange,
}: {
  open: boolean;
  columns: string[];
  catalog: string[];
  onClose: () => void;
  onChange: (columns: string[]) => void;
}) {
  const [order, setOrder] = useState<string[]>(() => arrange(columns, catalog));
  const dragKey = useRef<string | null>(null);
  const orderRef = useRef(order);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const next = arrange(columns, catalog);
    orderRef.current = next;
    setOrder(next);
  }, [columns, catalog]);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (ref.current?.contains(event.target as Node)) return;
      onClose();
    }
    window.addEventListener("mousedown", onPointer);
    return () => window.removeEventListener("mousedown", onPointer);
  }, [open, onClose]);

  if (!open) return null;

  const selected = new Set(columns);

  function persist(nextOrder: string[], nextSelected: Set<string>) {
    const visible = nextOrder.filter((key) => key === "name" || nextSelected.has(key));
    onChange(["name", ...visible.filter((key) => key !== "name")]);
  }

  function move(overKey: string) {
    const fromKey = dragKey.current;
    if (!fromKey || fromKey === "name" || overKey === "name" || fromKey === overKey) return;
    setOrder((current) => {
      const next = [...current];
      const from = next.indexOf(fromKey);
      const to = next.indexOf(overKey);
      if (from < 0 || to < 0) return current;
      next.splice(from, 1);
      next.splice(to, 0, fromKey);
      orderRef.current = next;
      return next;
    });
  }

  return (
    <div ref={ref} className="absolute right-0 z-30 mt-1 w-56 rounded-md border border-stone-200 bg-white p-1 shadow-lg">
      {order.map((key) => {
        const locked = key === "name";
        return (
          <div
            key={key}
            onDragOver={(event) => {
              event.preventDefault();
              move(key);
            }}
            className="flex items-center gap-2 rounded px-1 py-1 text-sm"
          >
            <span
              role={locked ? undefined : "button"}
              aria-label={locked ? undefined : `Порядок: ${COLUMN_LABELS[key] ?? key.replace(/^cf:/, "")}`}
              draggable={!locked}
              onDragStart={() => {
                dragKey.current = key;
              }}
              onDragEnd={() => {
                dragKey.current = null;
                persist(orderRef.current, selected);
              }}
              className={`w-4 select-none text-center text-stone-400 ${locked ? "cursor-default" : "cursor-grab"}`}
              title={locked ? undefined : "Порядок"}
            >
              {locked ? "" : "⋮⋮"}
            </span>
            <label className="flex min-w-0 flex-1 items-center gap-2">
              <input
                type="checkbox"
                checked={locked || selected.has(key)}
                disabled={locked}
                onChange={() => {
                  const next = new Set(selected);
                  if (next.has(key)) next.delete(key);
                  else next.add(key);
                  persist(order, next);
                }}
              />
              <span className="truncate">{COLUMN_LABELS[key] ?? key.replace(/^cf:/, "")}</span>
            </label>
          </div>
        );
      })}
    </div>
  );
}

function arrange(columns: string[], catalog: string[]) {
  const known = new Set(catalog);
  const shown = columns.filter((key) => known.has(key) || key.startsWith("cf:"));
  const hidden = catalog.filter((key) => !shown.includes(key));
  return [...shown, ...hidden];
}
