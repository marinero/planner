"use client";

import { useLayoutEffect, useState } from "react";
import { fitContentWidths, type ColumnWidths } from "@/lib/column-width";

export function useFittedWidths(
  columns: string[],
  labels: Record<string, string>,
  valuesFor: (key: string) => string[],
  stored: ColumnWidths,
) {
  const [fitted, setFitted] = useState<ColumnWidths>({});
  const columnsKey = columns.join("|");
  const storedKey = `${stored.space ?? ""}:${stored.assignees ?? ""}`;
  const valuesKey = columns
    .filter((key) => key === "space" || key === "assignees")
    .map((key) => valuesFor(key).join("\n"))
    .join("|");

  useLayoutEffect(() => {
    setFitted(fitContentWidths(columns, labels, valuesFor, stored));
  }, [columnsKey, storedKey, valuesKey]);

  return fitted;
}
