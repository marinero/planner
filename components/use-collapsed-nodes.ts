"use client";

import { useEffect, useRef, useState } from "react";

export function useCollapsedNodes(storageKey: string) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const savedFor = useRef<string | null>(null);

  useEffect(() => {
    let ids: string[] = [];
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) ids = JSON.parse(raw) as string[];
    } catch {
      ids = [];
    }
    setCollapsed(new Set(ids));
    savedFor.current = null;
  }, [storageKey]);

  useEffect(() => {
    if (savedFor.current === null) {
      savedFor.current = storageKey;
      return;
    }
    if (savedFor.current !== storageKey) return;
    localStorage.setItem(storageKey, JSON.stringify([...collapsed]));
  }, [collapsed, storageKey]);

  return [collapsed, setCollapsed] as const;
}
