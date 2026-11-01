"use client";

import { useEffect, useRef, useState } from "react";

export function useStoredNumber(storageKey: string, fallback: number) {
  const [value, setValue] = useState(fallback);
  const savedFor = useRef<string | null>(null);

  useEffect(() => {
    let next = fallback;
    try {
      const raw = localStorage.getItem(storageKey);
      const parsed = raw == null ? NaN : Number(raw);
      if (Number.isFinite(parsed)) next = parsed;
    } catch {
      next = fallback;
    }
    setValue(next);
    savedFor.current = null;
  }, [storageKey, fallback]);

  useEffect(() => {
    if (savedFor.current === null) {
      savedFor.current = storageKey;
      return;
    }
    if (savedFor.current !== storageKey) return;
    localStorage.setItem(storageKey, String(value));
  }, [value, storageKey]);

  return [value, setValue] as const;
}
