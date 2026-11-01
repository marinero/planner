"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Kind = "task" | "milestone";

export function AddTaskButton({ onCreate }: { onCreate: (kind: Kind) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (ref.current?.contains(event.target as Node)) return;
      setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative inline-flex">
      <button type="button" onClick={() => onCreate("task")} className="rounded-l-md bg-stone-900 px-2.5 py-1 text-sm text-white hover:bg-stone-800">
        + Task
      </button>
      <button
        type="button"
        aria-label="Task или Milestone"
        onClick={() => setOpen((current) => !current)}
        className="rounded-r-md border-l border-stone-700 bg-stone-900 px-1.5 py-1 text-xs text-white hover:bg-stone-800"
      >
        ▾
      </button>
      {open ? <KindList className="absolute left-0 top-full z-40 mt-1" onCreate={onCreate} close={() => setOpen(false)} /> : null}
    </div>
  );
}

export function PlusMenu({ label, onCreate }: { label: string; onCreate: (kind: Kind) => void }) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    function onPointer(event: MouseEvent) {
      if (ref.current?.contains(event.target as Node)) return;
      setMenu(null);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenu(null);
    }
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const rect = event.currentTarget.getBoundingClientRect();
          setMenu({ x: rect.left, y: rect.bottom + 4 });
        }}
        className="shrink-0 rounded px-1 text-base leading-none text-stone-500 opacity-0 hover:bg-stone-200 hover:text-stone-900 group-hover/project:opacity-100 group-hover/row:opacity-100"
      >
        +
      </button>
      {menu
        ? createPortal(
            <div ref={ref} className="fixed z-[80]" style={{ left: menu.x, top: menu.y }}>
              <KindList onCreate={onCreate} close={() => setMenu(null)} />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

function KindList({ onCreate, close, className = "" }: { onCreate: (kind: Kind) => void; close: () => void; className?: string }) {
  return (
    <div className={`w-36 rounded-md border border-stone-200 bg-white py-1 shadow-lg ${className}`}>
      {(
        [
          ["task", "Task"],
          ["milestone", "Milestone"],
        ] as const
      ).map(([kind, label]) => (
        <button
          key={kind}
          type="button"
          className="block w-full px-3 py-1.5 text-left text-sm hover:bg-stone-100"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            close();
            onCreate(kind);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
