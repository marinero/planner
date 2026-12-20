"use client";

import { useEffect, useRef, useState } from "react";
import { DEFAULT_GANTT_VIEW, parseGanttView, type GanttView } from "@/lib/gantt-view";

export function useStoredGanttView(storageKey: string) {
  const [view, setView] = useState<GanttView>(DEFAULT_GANTT_VIEW);
  const savedFor = useRef<string | null>(null);

  useEffect(() => {
    let next = DEFAULT_GANTT_VIEW;
    try {
      next = parseGanttView(localStorage.getItem(storageKey));
    } catch {
      next = DEFAULT_GANTT_VIEW;
    }
    setView(next);
    savedFor.current = null;
  }, [storageKey]);

  useEffect(() => {
    if (savedFor.current === null) {
      savedFor.current = storageKey;
      return;
    }
    if (savedFor.current !== storageKey) return;
    localStorage.setItem(storageKey, JSON.stringify(view));
  }, [storageKey, view]);

  return [view, setView] as const;
}
