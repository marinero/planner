"use client";

import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/status-badge";
import { UserHover } from "@/components/user-hover";
import { assignableUsers } from "@/lib/roles";
import { PLAN_STATUSES, statusPaint } from "@/lib/status";
import { collectDescendants } from "@/lib/placement";
import type { DirectoryUser, NavSpace, NavTeam, TaskRecord } from "@/lib/types";

type Outline = { id: string; parentId: string | null; name: string; sortOrder: number };
type Menu = "status" | "assignee" | "move" | null;

export function SelectionBar({
  count,
  tasks,
  selected,
  users,
  teams,
  nav,
  projectId,
  onClear,
  onStatus,
  onAssignee,
  onMove,
  onKind,
  onDelete,
}: {
  count: number;
  tasks: TaskRecord[];
  selected: Set<string>;
  users: DirectoryUser[];
  teams: NavTeam[];
  nav: NavSpace[];
  projectId: string;
  onClear: () => void;
  onStatus: (status: string) => void;
  onAssignee: (assignee: { kind: "user" | "team"; id: string } | null) => void;
  onMove: (targetProjectId: string, parentId: string | null) => void;
  onKind: (kind: "task" | "milestone") => void;
  onDelete: () => void;
}) {
  const [menu, setMenu] = useState<Menu>(null);
  const [targetProject, setTargetProject] = useState(projectId);
  const [outline, setOutline] = useState<Outline[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (menu !== "move") return;
    if (targetProject === projectId) {
      setOutline(tasks.map((task) => ({ id: task.id, parentId: task.parentId, name: task.name, sortOrder: task.sortOrder })));
      return;
    }
    let cancel = false;
    setLoading(true);
    fetch(`/api/projects/${targetProject}/tasks`)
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
  }, [menu, targetProject, projectId, tasks]);

  function toggle(next: Menu) {
    setMenu((current) => (current === next ? null : next));
    if (next === "move") setTargetProject(projectId);
  }

  const forbidden =
    targetProject === projectId ? collectDescendants(tasks, [...selected]) : new Set<string>();
  const destinations = outlineRows(outline, forbidden);

  return (
    <div className="absolute bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-lg bg-stone-900 px-2 py-1.5 text-sm text-white shadow-xl">
      <span className="px-2 whitespace-nowrap">{count} выбрано</span>
      <button type="button" onClick={onClear} className="rounded px-1.5 py-0.5 text-stone-300 hover:bg-stone-800 hover:text-white" aria-label="Снять выбор">
        ×
      </button>
      <span className="mx-1 h-5 w-px bg-stone-700" />
      <div className="relative">
        <BarButton active={menu === "status"} onClick={() => toggle("status")}>
          Статус
        </BarButton>
        {menu === "status" ? (
          <div className="absolute bottom-full left-0 z-50 mb-2 w-44 rounded-md border border-stone-200 bg-white p-1 text-stone-900 shadow-lg">
            {PLAN_STATUSES.map((status) => (
              <button
                key={status}
                type="button"
                className="flex w-full rounded px-1 py-1 hover:bg-stone-100"
                onClick={() => {
                  setMenu(null);
                  onStatus(status);
                }}
              >
                <StatusBadge status={statusPaint(status).status} />
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="relative">
        <BarButton active={menu === "assignee"} onClick={() => toggle("assignee")}>
          Исполнитель
        </BarButton>
        {menu === "assignee" ? (
          <div className="absolute bottom-full left-0 z-50 mb-2 max-h-72 w-56 overflow-auto rounded-md border border-stone-200 bg-white p-1 text-stone-900 shadow-lg">
            <button type="button" className="block w-full rounded px-2 py-1 text-left text-sm hover:bg-stone-100" onClick={() => { setMenu(null); onAssignee(null); }}>
              Убрать
            </button>
            {assignableUsers(users).map((user) => (
              <UserHover key={user.id} user={user} className="block">
                <button
                  type="button"
                  className="block w-full truncate rounded px-2 py-1 text-left text-sm hover:bg-stone-100"
                  onClick={() => {
                    setMenu(null);
                    onAssignee({ kind: "user", id: user.id });
                  }}
                >
                  {user.name}
                </button>
              </UserHover>
            ))}
            {teams.length > 0 ? <div className="px-2 pb-1 pt-2 text-[11px] uppercase tracking-wide text-stone-400">Команды</div> : null}
            {teams.map((team) => (
              <button
                key={team.id}
                type="button"
                className="block w-full truncate rounded px-2 py-1 text-left text-sm hover:bg-stone-100"
                onClick={() => {
                  setMenu(null);
                  onAssignee({ kind: "team", id: team.id });
                }}
              >
                {team.name}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="relative">
        <BarButton active={menu === "move"} onClick={() => toggle("move")}>
          Переместить
        </BarButton>
        {menu === "move" ? (
          <div className="absolute bottom-full left-0 z-50 mb-2 flex max-h-80 w-[420px] overflow-hidden rounded-md border border-stone-200 bg-white text-stone-900 shadow-lg">
            <div className="w-40 shrink-0 overflow-auto border-r border-stone-200 p-1">
              {nav.filter((space) => space.canManage).map((space) => (
                <div key={space.id} className="mb-1">
                  <div className="truncate px-2 py-1 text-[11px] uppercase tracking-wide text-stone-400">{space.name}</div>
                  {space.projects.map((project) => (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => setTargetProject(project.id)}
                      className={`block w-full truncate rounded px-2 py-1 text-left text-sm ${targetProject === project.id ? "bg-stone-900 text-white" : "hover:bg-stone-100"}`}
                    >
                      {project.name}
                    </button>
                  ))}
                </div>
              ))}
            </div>
            <div className="min-w-0 flex-1 overflow-auto p-1">
              <button type="button" className="block w-full rounded px-2 py-1 text-left text-sm hover:bg-stone-100" onClick={() => { setMenu(null); onMove(targetProject, null); }}>
                Корень
              </button>
              {loading && targetProject !== projectId ? <div className="px-2 py-1 text-sm text-stone-400">Загрузка…</div> : null}
              {destinations.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  disabled={row.disabled}
                  className="block w-full truncate rounded px-2 py-1 text-left text-sm hover:bg-stone-100 disabled:cursor-default disabled:text-stone-300 disabled:hover:bg-transparent"
                  style={{ paddingLeft: 8 + row.depth * 14 }}
                  onClick={() => {
                    if (row.disabled) return;
                    setMenu(null);
                    onMove(targetProject, row.id);
                  }}
                >
                  {row.name}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      <span className="mx-1 h-5 w-px bg-stone-700" />
      <BarButton active={false} onClick={() => onKind("task")}>
        Задача
      </BarButton>
      <BarButton active={false} onClick={() => onKind("milestone")}>
        Веха
      </BarButton>
      <span className="mx-1 h-5 w-px bg-stone-700" />
      <button type="button" onClick={onDelete} className="rounded px-2 py-1 hover:bg-stone-800" aria-label="Удалить">
        <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden>
          <path d="M3.2 4.2h9.6M6.2 4.2V3.2A1.2 1.2 0 0 1 7.4 2h1.2a1.2 1.2 0 0 1 1.2 1.2v1M4.4 4.2l.6 9.1a1 1 0 0 0 1 .9h3.9a1 1 0 0 0 1-.9l.6-9.1" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

function BarButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`whitespace-nowrap rounded px-2 py-1 ${active ? "bg-stone-700" : "hover:bg-stone-800"}`}>
      {children}
    </button>
  );
}

function outlineRows(items: Outline[], forbidden: Set<string>) {
  const byParent = new Map<string | null, Outline[]>();
  for (const item of items) {
    const list = byParent.get(item.parentId) ?? [];
    list.push(item);
    byParent.set(item.parentId, list);
  }
  for (const list of byParent.values()) list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  const out: { id: string; name: string; depth: number; disabled: boolean }[] = [];
  const walk = (parentId: string | null, depth: number, blocked: boolean) => {
    for (const item of byParent.get(parentId) ?? []) {
      const disabled = blocked || forbidden.has(item.id);
      out.push({ id: item.id, name: item.name, depth, disabled });
      walk(item.id, depth + 1, disabled);
    }
  };
  walk(null, 0, false);
  return out;
}
