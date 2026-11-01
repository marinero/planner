"use client";

import { useEffect, useRef, useState } from "react";
import { resolveDrop, rootsInOrder, type Marker, type Placement } from "@/lib/placement";
import type { TaskNode } from "@/lib/tree";
import type { TaskRecord } from "@/lib/types";

export function useRowDrag({
  enabled,
  rows,
  tasks,
  selected,
  onSelect,
  onPlace,
}: {
  enabled: boolean;
  rows: TaskNode[];
  tasks: TaskRecord[];
  selected: Set<string>;
  onSelect: (id: string, shift: boolean, visibleIds: string[]) => void;
  onPlace: (ids: string[], parentId: string | null, beforeId: string | null) => void;
}) {
  const [marker, setMarker] = useState<Marker | null>(null);
  const drag = useRef<{ id: string; y: number; moved: boolean; ids: string[]; pending: Placement | null } | null>(null);
  const rowsRef = useRef(rows);
  const tasksRef = useRef(tasks);
  const selectedRef = useRef(selected);
  rowsRef.current = rows;
  tasksRef.current = tasks;
  selectedRef.current = selected;

  useEffect(() => {
    function move(event: PointerEvent) {
      const current = drag.current;
      if (!current) return;
      if (!current.moved && Math.abs(event.clientY - current.y) < 4) return;
      current.moved = true;
      document.body.style.cursor = "grabbing";
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      const rowEl = hit?.closest("[data-task-row]");
      const hoverId = rowEl?.getAttribute("data-task-row");
      if (!hoverId || !(rowEl instanceof HTMLElement)) {
        current.pending = null;
        setMarker(null);
        return;
      }
      const rect = rowEl.getBoundingClientRect();
      const half = event.clientY < rect.top + rect.height / 2 ? "before" : "after";
      const visible = rowsRef.current.map((row) => ({ id: row.id, parentId: row.parentId, depth: row.depth }));
      const resolved = resolveDrop(visible, new Set(current.ids), hoverId, half);
      current.pending = resolved?.target ?? null;
      setMarker(resolved?.marker ?? null);
    }
    function up(event: PointerEvent) {
      const current = drag.current;
      if (!current) return;
      drag.current = null;
      setMarker(null);
      document.body.style.cursor = "";
      if (!current.moved) {
        onSelect(current.id, event.shiftKey, rowsRef.current.map((row) => row.id));
        return;
      }
      if (current.pending) onPlace(current.ids, current.pending.parentId, current.pending.beforeId);
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.style.cursor = "";
    };
  }, [onPlace, onSelect]);

  function onGripPointerDown(event: React.PointerEvent, id: string) {
    if (!enabled) return;
    event.preventDefault();
    event.stopPropagation();
    const chosen = selectedRef.current.has(id) ? rootsInOrder(tasksRef.current, selectedRef.current) : [id];
    drag.current = { id, y: event.clientY, moved: false, ids: chosen.length ? chosen : [id], pending: null };
  }

  return { marker, onGripPointerDown };
}
