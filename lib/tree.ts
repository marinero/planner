import { durationWorkDays } from "./dates";
import { hasStartedStatus, isCanceledStatus, isCompletedStatus } from "./status";
import type { TaskRecord } from "./types";

export type TaskNode = TaskRecord & {
  children: TaskNode[];
  depth: number;
  rollupStart: string | null;
  rollupEnd: string | null;
};

export function buildForest(tasks: TaskRecord[]): TaskNode[] {
  const byParent = new Map<string | null, TaskRecord[]>();
  for (const task of tasks) {
    const list = byParent.get(task.parentId) ?? [];
    list.push(task);
    byParent.set(task.parentId, list);
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }

  const walk = (parentId: string | null, depth: number): TaskNode[] => {
    return (byParent.get(parentId) ?? []).map((task) => {
      const children = walk(task.id, depth + 1);
      const node: TaskNode = {
        ...task,
        children,
        depth,
        rollupStart: task.startDate,
        rollupEnd: task.endDate,
      };
      if (children.length > 0) {
        const starts = children.map((child) => child.rollupStart).filter((value): value is string => Boolean(value));
        const ends = children.map((child) => child.rollupEnd).filter((value): value is string => Boolean(value));
        node.rollupStart = starts.length ? [...starts].sort()[0] : null;
        node.rollupEnd = ends.length ? [...ends].sort().at(-1) ?? null : null;
        const leaves = collectLeaves(children).filter((leaf) => !isCanceledStatus(leaf.status));
        if (leaves.length > 0 && leaves.every((leaf) => isCompletedStatus(leaf.status))) {
          node.status = "completed";
          node.statusColor = "#059669";
        } else if (leaves.some((leaf) => hasStartedStatus(leaf.status)) || isCompletedStatus(node.status)) {
          node.status = "in progress";
          node.statusColor = "#2563eb";
        }
      }
      if (node.kind === "milestone") node.rollupEnd = node.rollupStart;
      return node;
    });
  };

  return walk(null, 0);
}

export function flatten(nodes: TaskNode[], collapsed: Set<string>): TaskNode[] {
  const out: TaskNode[] = [];
  const walk = (list: TaskNode[]) => {
    for (const node of list) {
      out.push(node);
      if (!collapsed.has(node.id)) walk(node.children);
    }
  };
  walk(nodes);
  return out;
}

export function descendantLeaves(node: TaskNode): TaskNode[] {
  if (node.children.length === 0) return [node];
  return node.children.flatMap(descendantLeaves);
}

export function workDaysSpent(node: TaskNode): number | null {
  if (node.children.length > 0) {
    let total = 0;
    let seen = false;
    for (const child of node.children) {
      const value = workDaysSpent(child);
      if (value == null) continue;
      total += value;
      seen = true;
    }
    return seen ? total : null;
  }
  return durationWorkDays(node.rollupStart, node.rollupEnd);
}

export function formatWorkDaysSpent(node: TaskNode): string {
  const value = workDaysSpent(node);
  return value == null ? "" : String(value);
}

function collectLeaves(nodes: TaskNode[]): TaskNode[] {
  return nodes.flatMap((node) => (node.children.length === 0 ? [node] : collectLeaves(node.children)));
}

export function findNode(nodes: TaskNode[], id: string): TaskNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    const nested = findNode(node.children, id);
    if (nested) return nested;
  }
  return null;
}
