"use client";

import { useEffect } from "react";

export type ProjectOption = { id: string; name: string };
export type SpaceOption = { id: string; name: string; projects: ProjectOption[] };

export function SpaceFilterDialog({
  spaces,
  selectedSpaceIds,
  selectedProjectIds,
  onChange,
  onClose,
}: {
  spaces: SpaceOption[];
  selectedSpaceIds: string[];
  selectedProjectIds: string[];
  onChange: (next: { spaceIds: string[]; projectIds: string[] }) => void;
  onClose: () => void;
}) {
  const selectedSpaces = new Set(selectedSpaceIds);
  const selectedProjects = new Set(selectedProjectIds);
  const allProjects = spaces.flatMap((space) => space.projects);
  const allSelected =
    spaces.length > 0 &&
    spaces.every((space) => selectedSpaces.has(space.id)) &&
    allProjects.every((project) => selectedProjects.has(project.id));

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function emit(spaceIds: Set<string>, projectIds: Set<string>) {
    onChange({
      spaceIds: spaces.filter((space) => spaceIds.has(space.id)).map((space) => space.id),
      projectIds: allProjects.filter((project) => projectIds.has(project.id)).map((project) => project.id),
    });
  }

  function toggleAll() {
    if (allSelected) {
      onChange({ spaceIds: [], projectIds: [] });
      return;
    }
    onChange({
      spaceIds: spaces.map((space) => space.id),
      projectIds: allProjects.map((project) => project.id),
    });
  }

  function toggleSpace(space: SpaceOption) {
    const nextSpaces = new Set(selectedSpaces);
    const nextProjects = new Set(selectedProjects);
    const fullyOn =
      selectedSpaces.has(space.id) && space.projects.every((project) => selectedProjects.has(project.id));
    if (fullyOn) {
      nextSpaces.delete(space.id);
      for (const project of space.projects) nextProjects.delete(project.id);
    } else {
      nextSpaces.add(space.id);
      for (const project of space.projects) nextProjects.add(project.id);
    }
    emit(nextSpaces, nextProjects);
  }

  function toggleProject(space: SpaceOption, projectId: string) {
    const nextSpaces = new Set(selectedSpaces);
    const nextProjects = new Set(selectedProjects);
    const projectOn = selectedSpaces.has(space.id) && nextProjects.has(projectId);
    if (projectOn) {
      nextProjects.delete(projectId);
      if (!space.projects.some((project) => nextProjects.has(project.id))) nextSpaces.delete(space.id);
    } else {
      nextProjects.add(projectId);
      nextSpaces.add(space.id);
    }
    emit(nextSpaces, nextProjects);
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
            Spaces & Projects
          </h2>
          <p className="mt-1 text-xs text-stone-500">Отмеченные пространства и проекты попадают в выборку.</p>
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-2 py-2">
          {spaces.length === 0 ? <p className="px-2 py-1 text-sm text-stone-400">Нет пространств</p> : null}
          {spaces.length > 0 ? (
            <label className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-stone-700 hover:bg-stone-50">
              <input type="checkbox" checked={allSelected} onChange={toggleAll} />
              <span>Все</span>
            </label>
          ) : null}
          {spaces.map((space) => {
            const selectedCount = space.projects.filter((project) => selectedProjects.has(project.id)).length;
            const spaceChecked = selectedSpaces.has(space.id) && (space.projects.length === 0 || selectedCount === space.projects.length);
            const spacePartial = selectedSpaces.has(space.id) && selectedCount > 0 && selectedCount < space.projects.length;
            return (
              <div key={space.id}>
                <label className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-stone-700 hover:bg-stone-50">
                  <input
                    type="checkbox"
                    checked={spaceChecked}
                    ref={(element) => {
                      if (element) element.indeterminate = spacePartial;
                    }}
                    onChange={() => toggleSpace(space)}
                  />
                  <span className="truncate">{space.name}</span>
                </label>
                {space.projects.map((project) => (
                  <label
                    key={project.id}
                    className="flex items-center gap-2 rounded-md py-1.5 pl-8 pr-2 text-sm text-stone-700 hover:bg-stone-50"
                  >
                    <input
                      type="checkbox"
                      checked={selectedSpaces.has(space.id) && selectedProjects.has(project.id)}
                      onChange={() => toggleProject(space, project.id)}
                    />
                    <span className="truncate">{project.name}</span>
                  </label>
                ))}
              </div>
            );
          })}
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
