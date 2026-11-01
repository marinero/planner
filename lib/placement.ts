export type Placement = { parentId: string | null; beforeId: string | null };
export type Marker = { rowId: string; edge: "top" | "bottom" };
export type DropRow = { id: string; parentId: string | null; depth: number };

type TreeRow = { id: string; parentId: string | null; sortOrder: number; name: string };

export function collectDescendants(rows: { id: string; parentId: string | null }[], roots: string[]): Set<string> {
  const byParent = new Map<string | null, string[]>();
  for (const row of rows) {
    const list = byParent.get(row.parentId) ?? [];
    list.push(row.id);
    byParent.set(row.parentId, list);
  }
  const out = new Set<string>();
  const walk = (id: string) => {
    if (out.has(id)) return;
    out.add(id);
    for (const child of byParent.get(id) ?? []) walk(child);
  };
  for (const id of roots) walk(id);
  return out;
}

export function rootsInOrder(tasks: TreeRow[], selected: Set<string>): string[] {
  const byParent = new Map<string | null, TreeRow[]>();
  for (const task of tasks) {
    const list = byParent.get(task.parentId) ?? [];
    list.push(task);
    byParent.set(task.parentId, list);
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }
  const ordered: string[] = [];
  const walk = (parentId: string | null) => {
    for (const task of byParent.get(parentId) ?? []) {
      if (selected.has(task.id)) ordered.push(task.id);
      else walk(task.id);
    }
  };
  walk(null);
  return ordered;
}

export function applyPlacement<T extends TreeRow>(tasks: T[], ids: string[], parentId: string | null, beforeId: string | null): T[] {
  const moving = new Set(ids);
  const siblings = tasks
    .filter((task) => task.parentId === parentId && !moving.has(task.id))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  const block = ids.map((id) => tasks.find((task) => task.id === id)).filter((task): task is T => Boolean(task));
  const index = beforeId ? siblings.findIndex((task) => task.id === beforeId) : siblings.length;
  const at = index < 0 ? siblings.length : index;
  const ordered = [...siblings.slice(0, at), ...block, ...siblings.slice(at)];
  const order = new Map(ordered.map((task, position) => [task.id, position]));
  return tasks.map((task) => {
    const sortOrder = order.get(task.id);
    if (sortOrder == null) return task;
    return { ...task, parentId: moving.has(task.id) ? parentId : task.parentId, sortOrder };
  });
}

export function resolveDrop(
  rows: DropRow[],
  dragged: Set<string>,
  hoverId: string,
  half: "before" | "after",
): { target: Placement; marker: Marker } | null {
  const hover = rows.find((row) => row.id === hoverId);
  if (!hover || insideDragged(rows, hover, dragged)) return null;

  if (half === "before") {
    if (dragged.has(hover.id)) return null;
    return { target: { parentId: hover.parentId, beforeId: hover.id }, marker: { rowId: hover.id, edge: "top" } };
  }

  const open = rows.some((row) => row.parentId === hover.id);
  if (open && !dragged.has(hover.id)) {
    const firstChild = rows.find((row) => row.parentId === hover.id && !dragged.has(row.id));
    if (firstChild) {
      return { target: { parentId: hover.id, beforeId: firstChild.id }, marker: { rowId: firstChild.id, edge: "top" } };
    }
    return { target: { parentId: hover.id, beforeId: null }, marker: { rowId: hover.id, edge: "bottom" } };
  }

  const next = nextSibling(rows, hover, dragged);
  if (next) return { target: { parentId: hover.parentId, beforeId: next.id }, marker: { rowId: next.id, edge: "top" } };
  return { target: { parentId: hover.parentId, beforeId: null }, marker: { rowId: hover.id, edge: "bottom" } };
}

function insideDragged(rows: DropRow[], node: DropRow, dragged: Set<string>): boolean {
  if (dragged.has(node.id)) return true;
  const byId = new Map(rows.map((row) => [row.id, row]));
  let parent = node.parentId;
  while (parent) {
    if (dragged.has(parent)) return true;
    parent = byId.get(parent)?.parentId ?? null;
  }
  return false;
}

function nextSibling(rows: DropRow[], hover: DropRow, dragged: Set<string>): DropRow | null {
  let index = rows.findIndex((row) => row.id === hover.id) + 1;
  while (index < rows.length && rows[index].depth > hover.depth) index += 1;
  while (index < rows.length) {
    const row = rows[index];
    if (row.parentId !== hover.parentId || row.depth !== hover.depth) return null;
    if (!dragged.has(row.id)) return row;
    index += 1;
    while (index < rows.length && rows[index].depth > row.depth) index += 1;
  }
  return null;
}
