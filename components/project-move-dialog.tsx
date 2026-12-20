"use client";

import { useEffect, useState } from "react";
import type { NavSpace } from "@/lib/types";

type Outline = { id: string; parentId: string | null; name: string; sortOrder: number };

export function ProjectMoveDialog({
  project,
  spaceId,
  nav,
  onClose,
  onMoved,
}: {
  project: { id: string; name: string };
  spaceId: string;
  nav: NavSpace[];
  onClose: () => void;
  onMoved: (result: { kind: "space"; spaceId: string } | { kind: "task"; projectId: string }) => void;
}) {
  const spaces = nav.filter((space) => space.canManage);
  const [targetSpaceId, setTargetSpaceId] = useState(spaceId);
  const [targetProjectId, setTargetProjectId] = useState<string | null>(null);
  const [outline, setOutline] = useState<Outline[]>([]);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const targetSpace = spaces.find((space) => space.id === targetSpaceId) ?? spaces[0];
  const destinations = outlineRows(outline);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !pending) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, pending]);

  useEffect(() => {
    if (!targetProjectId) {
      setOutline([]);
      return;
    }
    let cancel = false;
    setLoading(true);
    fetch(`/api/projects/${targetProjectId}/tasks`)
      .then((response) => (response.ok ? response.json() : []))
      .then((data: Outline[]) => {
        if (!cancel) setOutline(Array.isArray(data) ? data : []);
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, [targetProjectId]);

  async function moveToSpace(nextSpaceId: string) {
    if (pending || nextSpaceId === spaceId) return;
    setPending(true);
    setError("");
    const response = await fetch(`/api/projects/${project.id}/move`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spaceId: nextSpaceId }),
    });
    setPending(false);
    if (!response.ok) {
      setError("Не удалось переместить проект");
      return;
    }
    onMoved({ kind: "space", spaceId: nextSpaceId });
  }

  async function convertInto(nextProjectId: string, parentId: string | null, parentName?: string) {
    if (pending || nextProjectId === project.id) return;
    const targetName = spaces.flatMap((space) => space.projects).find((item) => item.id === nextProjectId)?.name ?? "проект";
    const where = parentName ? `«${parentName}» в «${targetName}»` : `«${targetName}»`;
    if (!window.confirm(`Проект «${project.name}» станет групповой задачей в ${where}. Продолжить?`)) return;
    setPending(true);
    setError("");
    const response = await fetch(`/api/projects/${project.id}/move`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetProjectId: nextProjectId, parentId }),
    });
    setPending(false);
    if (!response.ok) {
      setError("Не удалось переместить проект");
      return;
    }
    onMoved({ kind: "task", projectId: nextProjectId });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/20 p-6" onMouseDown={() => !pending && onClose()}>
      <div
        role="dialog"
        aria-labelledby="project-move-title"
        className="flex max-h-[70vh] w-full max-w-2xl flex-col rounded-lg border border-stone-200 bg-white shadow-lg"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="border-b border-stone-200 px-4 py-3">
          <h2 id="project-move-title" className="text-sm font-semibold text-stone-900">
            Переместить
          </h2>
          <p className="mt-0.5 truncate text-xs text-stone-500">{project.name}</p>
          <p className="mt-1 text-xs text-stone-500">В другое пространство как проект или внутрь другого проекта как групповую задачу.</p>
        </div>
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div className="w-48 shrink-0 overflow-auto border-r border-stone-200 p-1">
            {spaces.map((space) => (
              <button
                key={space.id}
                type="button"
                onClick={() => {
                  setTargetSpaceId(space.id);
                  setTargetProjectId(null);
                }}
                className={`block w-full truncate rounded px-2 py-1.5 text-left text-sm ${
                  targetSpace?.id === space.id ? "bg-stone-900 text-white" : "hover:bg-stone-100"
                }`}
              >
                {space.name}
              </button>
            ))}
          </div>
          <div className="min-w-0 flex-1 overflow-auto p-2">
            {targetSpace && targetSpace.id !== spaceId ? (
              <button
                type="button"
                disabled={pending}
                onClick={() => void moveToSpace(targetSpace.id)}
                className="mb-2 block w-full rounded-md border border-stone-200 px-3 py-2 text-left text-sm hover:bg-stone-100 disabled:opacity-60"
              >
                Оставить проектом в «{targetSpace.name}»
              </button>
            ) : null}
            <div className="px-1 pb-1 text-[11px] uppercase tracking-wide text-stone-400">Как групповую задачу</div>
            {(targetSpace?.projects ?? [])
              .filter((item) => item.id !== project.id)
              .map((item) => (
                <div key={item.id} className="mb-1">
                  <button
                    type="button"
                    onClick={() => setTargetProjectId((current) => (current === item.id ? null : item.id))}
                    className={`block w-full truncate rounded px-2 py-1 text-left text-sm ${
                      targetProjectId === item.id ? "bg-lime-100 font-medium text-lime-950" : "hover:bg-stone-100"
                    }`}
                  >
                    {item.name}
                  </button>
                  {targetProjectId === item.id ? (
                    <div className="ml-2 border-l border-stone-200 pl-1">
                      <button
                        type="button"
                        disabled={pending}
                        className="block w-full rounded px-2 py-1 text-left text-sm hover:bg-stone-100 disabled:opacity-60"
                        onClick={() => void convertInto(item.id, null)}
                      >
                        Корень
                      </button>
                      {loading ? <div className="px-2 py-1 text-sm text-stone-400">Загрузка…</div> : null}
                      {destinations.map((row) => (
                        <button
                          key={row.id}
                          type="button"
                          disabled={pending}
                          className="block w-full truncate rounded px-2 py-1 text-left text-sm hover:bg-stone-100 disabled:opacity-60"
                          style={{ paddingLeft: 8 + row.depth * 14 }}
                          onClick={() => void convertInto(item.id, row.id, row.name)}
                        >
                          {row.name}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            {targetSpace && targetSpace.projects.filter((item) => item.id !== project.id).length === 0 && targetSpace.id === spaceId ? (
              <p className="px-2 py-1 text-sm text-stone-400">В этом пространстве нет другого проекта.</p>
            ) : null}
          </div>
        </div>
        {error ? <p className="px-4 pb-2 text-xs text-red-700">{error}</p> : null}
        <div className="flex justify-end border-t border-stone-200 px-4 py-2">
          <button
            type="button"
            disabled={pending}
            onClick={onClose}
            className="rounded-md px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-100 disabled:opacity-60"
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}

function outlineRows(items: Outline[]) {
  const byParent = new Map<string | null, Outline[]>();
  for (const item of items) {
    const list = byParent.get(item.parentId) ?? [];
    list.push(item);
    byParent.set(item.parentId, list);
  }
  for (const list of byParent.values()) list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  const out: { id: string; name: string; depth: number }[] = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const item of byParent.get(parentId) ?? []) {
      out.push({ id: item.id, name: item.name, depth });
      walk(item.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}
