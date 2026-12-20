import { daysBetween, shiftDate } from "./dates";
import type { ScheduleUpdate } from "./types";

export type DragMode = "move" | "start" | "end";

export type DragLeaf = {
  id: string;
  kind: "task" | "milestone";
  startDate: string | null;
  endDate: string | null;
};

export function dayDelta(dx: number, dayWidth: number): number {
  if (!dayWidth || dx === 0) return 0;
  const days = Math.sign(dx) * Math.round(Math.abs(dx) / dayWidth);
  return days === 0 ? 0 : days;
}

export function limitedDragDays(leaf: DragLeaf, days: number, mode: DragMode): number {
  if (mode === "move" || leaf.kind === "milestone" || days === 0) return days;
  const start = leaf.startDate || leaf.endDate;
  const end = leaf.endDate || leaf.startDate;
  if (!start || !end) return days;
  if (mode === "end") return Math.max(days, daysBetween(end, start));
  return Math.min(days, daysBetween(start, end));
}

export function shiftLeaf(leaf: DragLeaf, days: number): ScheduleUpdate {
  if (leaf.kind === "milestone") {
    const day = shiftDate(leaf.startDate || leaf.endDate || "", days);
    return { id: leaf.id, startDate: day, endDate: day };
  }
  return {
    id: leaf.id,
    startDate: leaf.startDate ? shiftDate(leaf.startDate, days) : null,
    endDate: leaf.endDate ? shiftDate(leaf.endDate, days) : null,
  };
}

export function resizeLeaf(leaf: DragLeaf, days: number, edge: "start" | "end"): ScheduleUpdate {
  const limited = limitedDragDays(leaf, days, edge);
  if (edge === "start") {
    const end = leaf.endDate || leaf.startDate;
    const start = leaf.startDate ? shiftDate(leaf.startDate, limited) : end;
    const nextStart = start && end && start > end ? end : start;
    return { id: leaf.id, startDate: nextStart, endDate: leaf.endDate ?? nextStart };
  }
  const start = leaf.startDate || leaf.endDate;
  const end = leaf.endDate ? shiftDate(leaf.endDate, limited) : start;
  const nextEnd = start && end && end < start ? start : end;
  return { id: leaf.id, startDate: leaf.startDate ?? nextEnd, endDate: nextEnd };
}

export function dragUpdates(leaves: DragLeaf[], days: number, mode: DragMode): ScheduleUpdate[] {
  if (days === 0) return [];
  if (mode === "move") return leaves.map((leaf) => shiftLeaf(leaf, days));
  const leaf = leaves[0];
  if (!leaf) return [];
  return [resizeLeaf(leaf, days, mode)];
}
