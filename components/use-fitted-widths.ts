"use client";

import { useLayoutEffect, useState } from "react";
import { fitContentWidths, isFitContentColumn, type ColumnWidths } from "@/lib/column-width";

export function useFittedWidths(
  columns: string[],
  labels: Record<string, string>,
  valuesFor: (key: string) => string[],
  stored: ColumnWidths,
) {
  const [fitted, setFitted] = useState<ColumnWidths>({});
  const columnsKey = columns.join("|");
  const storedKey = columns
    .filter(isFitContentColumn)
    .map((key) => stored[key] ?? "")
    .join(":");
  const valuesKey = columns
    .filter(isFitContentColumn)
    .map((key) => valuesFor(key).join("\n"))
    .join("|");

  useLayoutEffect(() => {
    setFitted(fitContentWidths(columns, labels, valuesFor, stored));
  }, [columnsKey, storedKey, valuesKey]);

  return fitted;
}
