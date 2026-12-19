"use client";

import { useEffect, useRef, useState } from "react";
import { clampColumnWidth, type ColumnWidths } from "@/lib/column-width";

export function useStoredWidths(storageKey: string, seedNameWidth?: number) {
  const [widths, setWidths] = useState<ColumnWidths>({});
  const savedFor = useRef<string | null>(null);

  useEffect(() => {
    let next: ColumnWidths = {};
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
            if (typeof value === "number") next[key] = clampColumnWidth(key, value);
          }
        }
      }
    } catch {
      next = {};
    }
    if (next.name == null && seedNameWidth != null) next.name = clampColumnWidth("name", seedNameWidth);
    setWidths(next);
    savedFor.current = null;
  }, [seedNameWidth, storageKey]);

  useEffect(() => {
    if (savedFor.current === null) {
      savedFor.current = storageKey;
      return;
    }
    if (savedFor.current !== storageKey) return;
    localStorage.setItem(storageKey, JSON.stringify(widths));
  }, [storageKey, widths]);

  function setColumnWidth(key: string, value: number) {
    setWidths((current) => ({ ...current, [key]: clampColumnWidth(key, value) }));
  }

  return [widths, setColumnWidth] as const;
}
