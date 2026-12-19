"use client";

import { useEffect } from "react";

export type SpaceOption = { id: string; name: string };

export function SpaceFilterDialog({
  spaces,
  selectedIds,
  onChange,
  onClose,
}: {
  spaces: SpaceOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  onClose: () => void;
}) {
  const selected = new Set(selectedIds);
  const allSelected = spaces.length > 0 && spaces.every((space) => selected.has(space.id));

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(spaces.filter((space) => next.has(space.id)).map((space) => space.id));
  }

  function toggleAll() {
    onChange(allSelected ? [] : spaces.map((space) => space.id));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/20 p-6" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-labelledby="space-filter-title"
        className="flex max-h-[70vh] w-full max-w-md flex-col rounded-lg border border-stone-200 bg-white shadow-lg"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="border-b border-stone-200 px-4 py-3">
          <h2 id="space-filter-title" className="text-sm font-semibold text-stone-900">
            Spaces
          </h2>
          <p className="mt-1 text-xs text-stone-500">Отмеченные пространства попадают в выборку.</p>
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-2 py-2">
          {spaces.length === 0 ? <p className="px-2 py-1 text-sm text-stone-400">Нет пространств</p> : null}
          {spaces.length > 0 ? (
            <label className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-stone-700 hover:bg-stone-50">
              <input type="checkbox" checked={allSelected} onChange={toggleAll} />
              <span>Все</span>
            </label>
          ) : null}
          {spaces.map((space) => (
            <label key={space.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-stone-700 hover:bg-stone-50">
              <input type="checkbox" checked={selected.has(space.id)} onChange={() => toggle(space.id)} />
              <span className="truncate">{space.name}</span>
            </label>
          ))}
        </div>
        <div className="flex justify-end border-t border-stone-200 px-4 py-2">
          <button type="button" onClick={onClose} className="rounded-md px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-100">
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}
