"use client";

import { useEffect, useRef, useState } from "react";
import { clampColumnWidth, type ColumnWidths } from "@/lib/column-width";

export function useStoredWidths(storageKey: string, seedNameWidth?: number) {
  const [widths, setWidths] = useState<ColumnWidths>({});
  const savedFor = useRef<string | null>(null);
  const seedNameWidthRef = useRef(seedNameWidth);
  seedNameWidthRef.current = seedNameWidth;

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
    const seed = seedNameWidthRef.current;
    if (next.name == null && seed != null) next.name = clampColumnWidth("name", seed);
    setWidths(next);
    savedFor.current = null;
  }, [storageKey]);

  useEffect(() => {
    if (seedNameWidth == null) return;
    setWidths((current) => (current.name != null ? current : { ...current, name: clampColumnWidth("name", seedNameWidth) }));
  }, [seedNameWidth]);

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
