"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PlusMenu } from "@/components/add-task-control";
import { ProjectMoveDialog } from "@/components/project-move-dialog";
import { SpaceMembersDialog } from "@/components/space-members";
import { TeamsBlock } from "@/components/teams-block";
import { UserManagementDialog } from "@/components/user-management";
import { UsersBlock } from "@/components/users-block";
import type { DirectoryUser, NavSpace, NavTeam } from "@/lib/types";

const STORAGE_KEY = "planner-collapsed-spaces";

export function AppShell({
  nav,
  teams = [],
  users = [],
  currentProjectId,
  title,
  user,
  storageUser,
  canEdit = false,
  signedIn = false,
  children,
}: {
  nav: NavSpace[];
  teams?: NavTeam[];
  users?: DirectoryUser[];
  currentProjectId?: string;
  title: string;
  user?: React.ReactNode;
  storageUser?: string;
  canEdit?: boolean;
  signedIn?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const todoActive = pathname === "/todo";
  const lastProjectKey = `planner-last-project:${storageUser || "local"}`;
  const [plannerHref, setPlannerHref] = useState(currentProjectId ? `/projects/${currentProjectId}` : "/");
  const [spaces, setSpaces] = useState(nav);
  const [collapsed, setCollapsed] = useState(() => defaultCollapsed(nav, currentProjectId));
  const [hydrated, setHydrated] = useState(false);
  const [menu, setMenu] = useState<
    | { kind: "space"; spaceId: string; x: number; y: number }
    | { kind: "project"; spaceId: string; projectId: string; x: number; y: number }
    | null
  >(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renamingProjectId, setRenamingProjectId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [addingSpace, setAddingSpace] = useState(false);
  const [spaceName, setSpaceName] = useState("");
  const [projectDraft, setProjectDraft] = useState<{ spaceId: string; name: string } | null>(null);
  const [membersSpace, setMembersSpace] = useState<NavSpace | null>(null);
  const [movingProject, setMovingProject] = useState<{ spaceId: string; project: { id: string; name: string } } | null>(null);
  const [manageUsers, setManageUsers] = useState<{ userId?: string } | null>(null);
  const [error, setError] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  const skipBlur = useRef(false);
  const spaceStorageKey = `${STORAGE_KEY}:${storageUser || "local"}`;

  useEffect(() => {
    setSpaces(nav);
  }, [nav]);

  useEffect(() => {
    if (currentProjectId) {
      sessionStorage.setItem(lastProjectKey, currentProjectId);
      setPlannerHref(`/projects/${currentProjectId}`);
      return;
    }
    const last = sessionStorage.getItem(lastProjectKey);
    setPlannerHref(last ? `/projects/${last}` : "/");
  }, [currentProjectId, lastProjectKey]);

  useEffect(() => {
    const raw = localStorage.getItem(spaceStorageKey);
    if (raw) {
      try {
        const ids = JSON.parse(raw) as string[];
        setCollapsed(new Set(ids));
      } catch {
        // ignore a broken saved value and keep the default
      }
    }
    setHydrated(true);
  }, [spaceStorageKey]);

  useEffect(() => {
    if (!currentProjectId) return;
    setCollapsed((current) => {
      const next = new Set(current);
      for (const space of spaces) {
        if (space.projects.some((project) => project.id === currentProjectId)) next.delete(space.id);
      }
      return next.size === current.size ? current : next;
    });
  }, [currentProjectId, spaces]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(spaceStorageKey, JSON.stringify([...collapsed]));
  }, [collapsed, hydrated, spaceStorageKey]);

  useEffect(() => {
    if (!menu) return;
    function onPointer(event: MouseEvent) {
      if (menuRef.current?.contains(event.target as Node)) return;
      setMenu(null);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenu(null);
    }
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  function toggle(spaceId: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(spaceId)) next.delete(spaceId);
      else next.add(spaceId);
      return next;
    });
  }

  function placeMenu(x: number, y: number, height: number) {
    const width = 180;
    return {
      x: Math.max(8, Math.min(x, window.innerWidth - width - 8)),
      y: y + height > window.innerHeight ? Math.max(8, y - height) : y,
    };
  }

  function openMenu(spaceId: string, x: number, y: number) {
    const space = spaces.find((item) => item.id === spaceId);
    if (!space?.canManage) return;
    setMenu({ kind: "space", spaceId, ...placeMenu(x, y, canEdit ? 148 : 112) });
  }

  function openProjectMenu(spaceId: string, projectId: string, x: number, y: number) {
    const space = spaces.find((item) => item.id === spaceId);
    if (!space?.canManage) return;
    setMenu({ kind: "project", spaceId, projectId, ...placeMenu(x, y, 108) });
  }

  async function submitSpace(event: React.FormEvent) {
    event.preventDefault();
    const name = spaceName.trim();
    if (!name) return;
    const response = await fetch("/api/spaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!response.ok) {
      setError("Не удалось создать пространство");
      return;
    }
    const created = (await response.json()) as { id: string; name: string };
    setSpaces((current) => [...current, { id: created.id, name: created.name, projects: [], canManage: true, canAdminister: true }]);
    setCollapsed((current) => {
      const next = new Set(current);
      next.delete(created.id);
      return next;
    });
    setAddingSpace(false);
    setSpaceName("");
    setError("");
    router.refresh();
  }

  async function submitRename(spaceId: string) {
    const name = renameValue.trim();
    const previous = spaces.find((space) => space.id === spaceId)?.name ?? "";
    if (!name || name === previous) {
      setRenamingId(null);
      return;
    }
    setSpaces((current) => current.map((space) => (space.id === spaceId ? { ...space, name } : space)));
    setRenamingId(null);
    const response = await fetch(`/api/spaces/${spaceId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!response.ok) {
      setSpaces((current) => current.map((space) => (space.id === spaceId ? { ...space, name: previous } : space)));
      setError("Не удалось переименовать пространство");
      return;
    }
    setError("");
    router.refresh();
  }

  async function addToProject(projectId: string, kind: "task" | "milestone") {
    const response = await fetch(`/api/projects/${projectId}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, parentId: null }),
    });
    if (!response.ok) {
      setError("Не удалось создать");
      return;
    }
    setError("");
    if (projectId !== currentProjectId) router.push(`/projects/${projectId}`);
    router.refresh();
  }

  async function submitProject(event: React.FormEvent) {
    event.preventDefault();
    if (!projectDraft) return;
    const name = projectDraft.name.trim();
    if (!name) return;
    const response = await fetch(`/api/spaces/${projectDraft.spaceId}/projects`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!response.ok) {
      setError("Не удалось создать проект");
      return;
    }
    const created = (await response.json()) as { id: string };
    setProjectDraft(null);
    setError("");
    router.push(`/projects/${created.id}`);
    router.refresh();
  }

  async function removeSpace(space: NavSpace) {
    setMenu(null);
    if (!window.confirm(`Удалить пространство «${space.name}» и все его проекты?`)) return;
    const response = await fetch(`/api/spaces/${space.id}`, { method: "DELETE" });
    if (!response.ok) {
      setError("Не удалось удалить пространство");
      return;
    }
    const ownsCurrent = space.projects.some((project) => project.id === currentProjectId);
    setSpaces((current) => current.filter((item) => item.id !== space.id));
    setError("");
    if (ownsCurrent) router.push("/");
    else router.refresh();
  }

  async function submitProjectRename(projectId: string) {
    const name = renameValue.trim();
    let previous = "";
    for (const space of spaces) {
      const project = space.projects.find((item) => item.id === projectId);
      if (project) previous = project.name;
    }
    if (!name || name === previous) {
      setRenamingProjectId(null);
      return;
    }
    setSpaces((current) =>
      current.map((space) => ({
        ...space,
        projects: space.projects.map((project) => (project.id === projectId ? { ...project, name } : project)),
      })),
    );
    setRenamingProjectId(null);
    const response = await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!response.ok) {
      setSpaces((current) =>
        current.map((space) => ({
          ...space,
          projects: space.projects.map((project) => (project.id === projectId ? { ...project, name: previous } : project)),
        })),
      );
      setError("Не удалось переименовать проект");
      return;
    }
    setError("");
    router.refresh();
  }

  function afterProjectMoved(result: { kind: "space"; spaceId: string } | { kind: "task"; projectId: string }) {
    const source = movingProject;
    setMovingProject(null);
    if (!source) return;
    if (result.kind === "space") {
      setSpaces((current) => {
        const project = current.flatMap((space) => space.projects).find((item) => item.id === source.project.id);
        if (!project) return current;
        return current.map((space) => {
          if (space.id === source.spaceId) return { ...space, projects: space.projects.filter((item) => item.id !== project.id) };
          if (space.id === result.spaceId) return { ...space, projects: [...space.projects, project] };
          return space;
        });
      });
      setCollapsed((current) => {
        const next = new Set(current);
        next.delete(result.spaceId);
        return next;
      });
      setError("");
      router.refresh();
      return;
    }
    setSpaces((current) =>
      current.map((space) =>
        space.id === source.spaceId ? { ...space, projects: space.projects.filter((item) => item.id !== source.project.id) } : space,
      ),
    );
    setError("");
    if (source.project.id === currentProjectId) {
      sessionStorage.setItem(lastProjectKey, result.projectId);
      router.push(`/projects/${result.projectId}`);
    }
    router.refresh();
  }

  async function removeProject(spaceId: string, project: { id: string; name: string }) {
    setMenu(null);
    if (!window.confirm(`Удалить проект «${project.name}» и все его задачи?`)) return;
    const response = await fetch(`/api/projects/${project.id}`, { method: "DELETE" });
    if (!response.ok) {
      setError("Не удалось удалить проект");
      return;
    }
    const space = spaces.find((item) => item.id === spaceId);
    const rest = space?.projects.filter((item) => item.id !== project.id) ?? [];
    setSpaces((current) =>
      current.map((item) => (item.id === spaceId ? { ...item, projects: item.projects.filter((entry) => entry.id !== project.id) } : item)),
    );
    setError("");
    if (project.id === currentProjectId) {
      if (rest[0]) router.push(`/projects/${rest[0].id}`);
      else router.push("/");
    }
    router.refresh();
  }

  const menuSpace = menu?.kind === "space" ? spaces.find((space) => space.id === menu.spaceId) : undefined;
  const menuProject = menu?.kind === "project" ? spaces.find((space) => space.id === menu.spaceId)?.projects.find((project) => project.id === menu.projectId) : undefined;

  return (
    <div className="flex h-screen min-w-[1100px]">
      <aside className="flex w-64 shrink-0 flex-col border-r border-stone-200 bg-white">
        <div className="flex h-10 items-center justify-between border-b border-stone-200 px-3">
          <Link href="/" className="cursor-pointer text-sm font-semibold tracking-wide text-stone-900">
            Planner
          </Link>
          {signedIn ? (
          <button
            type="button"
            aria-label="Добавить пространство"
            title="Добавить пространство"
            onClick={() => {
              setAddingSpace(true);
              setSpaceName("");
            }}
            className="cursor-pointer rounded px-1.5 text-lg leading-none text-stone-500 hover:bg-stone-100 hover:text-stone-900"
          >
            +
          </button>
          ) : null}
        </div>
        <nav className="flex-1 overflow-auto px-2 py-2">
          <section className="rounded-md border border-stone-200 p-1">
            <h2 className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-stone-400">Spaces</h2>
          {addingSpace ? (
            <form onSubmit={submitSpace} className="mb-2">
              <input
                autoFocus
                value={spaceName}
                onChange={(event) => setSpaceName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setAddingSpace(false);
                }}
                placeholder="Название пространства"
                className="w-full rounded-md border border-stone-300 px-2 py-1 text-sm"
              />
            </form>
          ) : null}
          {spaces.map((space) => {
            const open = !collapsed.has(space.id);
            return (
              <div key={space.id} className="group mb-2">
                <div
                  className="flex items-center"
                  onContextMenu={(event) => {
                    if (!space.canManage) return;
                    event.preventDefault();
                    openMenu(space.id, event.clientX, event.clientY);
                  }}
                >
                  {renamingId === space.id ? (
                    <form
                      className="min-w-0 flex-1"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void submitRename(space.id);
                      }}
                    >
                      <input
                        autoFocus
                        value={renameValue}
                        onChange={(event) => setRenameValue(event.target.value)}
                        onBlur={() => {
                          if (skipBlur.current) {
                            skipBlur.current = false;
                            return;
                          }
                          void submitRename(space.id);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Escape") {
                            skipBlur.current = true;
                            setRenamingId(null);
                          }
                        }}
                        className="w-full rounded-md border border-stone-300 px-2 py-1 text-xs"
                      />
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggle(space.id)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-left text-xs font-medium uppercase tracking-wide text-stone-500 hover:bg-stone-100"
                      aria-expanded={open}
                    >
                      <span className="w-3 shrink-0 text-stone-400">{open ? "▾" : "▸"}</span>
                      <span className="truncate">{space.name}</span>
                    </button>
                  )}
                  {space.canManage ? (
                  <button
                    type="button"
                    aria-label="Меню пространства"
                    title="Меню пространства"
                    onClick={(event) => {
                      event.stopPropagation();
                      const rect = event.currentTarget.getBoundingClientRect();
                      openMenu(space.id, rect.right - 180, rect.bottom + 4);
                    }}
                    className={`shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-sm font-normal leading-none tracking-widest text-stone-500 hover:bg-stone-100 ${
                      menu?.kind === "space" && menu.spaceId === space.id ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                    }`}
                  >
                    •••
                  </button>
                  ) : null}
                </div>
                {open ? (
                  <>
                    {projectDraft?.spaceId === space.id ? (
                      <form onSubmit={submitProject} className="py-1 pl-6 pr-2">
                        <input
                          autoFocus
                          value={projectDraft.name}
                          onChange={(event) => setProjectDraft({ spaceId: space.id, name: event.target.value })}
                          onKeyDown={(event) => {
                            if (event.key === "Escape") setProjectDraft(null);
                          }}
                          placeholder="Название проекта"
                          className="w-full rounded-md border border-stone-300 px-2 py-1 text-sm"
                        />
                      </form>
                    ) : null}
                    {space.projects.map((project) => {
                      const active = project.id === currentProjectId;
                      return (
                        <div
                          key={project.id}
                          className={`group/project flex items-center rounded-md pr-1 ${
                            active ? "bg-lime-100 font-medium text-lime-950" : "text-stone-700 hover:bg-stone-100"
                          }`}
                          onContextMenu={(event) => {
                            if (!space.canManage) return;
                            event.preventDefault();
                            openProjectMenu(space.id, project.id, event.clientX, event.clientY);
                          }}
                        >
                          {renamingProjectId === project.id ? (
                            <form
                              className="min-w-0 flex-1 py-1 pl-6 pr-1"
                              onSubmit={(event) => {
                                event.preventDefault();
                                void submitProjectRename(project.id);
                              }}
                            >
                              <input
                                autoFocus
                                value={renameValue}
                                onChange={(event) => setRenameValue(event.target.value)}
                                onBlur={() => {
                                  if (skipBlur.current) {
                                    skipBlur.current = false;
                                    return;
                                  }
                                  void submitProjectRename(project.id);
                                }}
                                onKeyDown={(event) => {
                                  if (event.key === "Escape") {
                                    skipBlur.current = true;
                                    setRenamingProjectId(null);
                                  }
                                }}
                                className="w-full rounded-md border border-stone-300 px-2 py-0.5 text-sm"
                              />
                            </form>
                          ) : (
                            <Link href={`/projects/${project.id}`} className="min-w-0 flex-1 cursor-pointer truncate py-1 pl-6 pr-1 text-sm">
                              {project.name}
                            </Link>
                          )}
                          {space.canManage && renamingProjectId !== project.id ? (
                            <button
                              type="button"
                              aria-label="Меню проекта"
                              title="Меню проекта"
                              onClick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                const rect = event.currentTarget.getBoundingClientRect();
                                openProjectMenu(space.id, project.id, rect.left, rect.bottom + 4);
                              }}
                              className={`shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-sm font-normal leading-none tracking-widest text-stone-500 hover:bg-stone-100 ${
                                menu?.kind === "project" && menu.projectId === project.id ? "opacity-100" : "opacity-0 group-hover/project:opacity-100"
                              }`}
                            >
                              •••
                            </button>
                          ) : null}
                          {space.canManage && renamingProjectId !== project.id ? <PlusMenu label="Добавить Task или Milestone" onCreate={(kind) => void addToProject(project.id, kind)} /> : null}
                        </div>
                      );
                    })}
                  </>
                ) : null}
              </div>
            );
          })}
          </section>
          <TeamsBlock teams={teams} users={users} canEdit={canEdit} />
          <UsersBlock
            users={users}
            currentEmail={storageUser}
            canEdit={canEdit}
            onManage={canEdit ? (userId) => setManageUsers({ userId }) : undefined}
          />
          {error ? <p className="px-2 text-xs text-red-700">{error}</p> : null}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-10 items-center gap-3 border-b border-stone-200 bg-white px-4">
          <div className="flex h-7 w-[min(32rem,calc(100%-12rem))] shrink-0 items-center rounded-md bg-stone-100 px-2" title={title}>
            <h1 className="min-w-0 truncate text-base font-semibold">{title}</h1>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href={plannerHref}
              className={`rounded-md px-3 py-1 text-sm ${todoActive ? "text-stone-700 hover:bg-stone-100" : "bg-stone-900 text-white"}`}
            >
              Planner
            </Link>
            <Link
              href="/todo"
              className={`rounded-md px-3 py-1 text-sm ${todoActive ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100"}`}
            >
              To Do
            </Link>
          </div>
          <div className="ml-auto shrink-0">{user}</div>
        </header>
        <main className="min-h-0 flex-1 overflow-hidden">{children}</main>
      </div>
      {menu && menuSpace ? (
        <div
          ref={menuRef}
          className="fixed z-50 w-44 rounded-md border border-stone-200 bg-white py-1 shadow-lg"
          style={{ left: menu.x, top: menu.y }}
        >
          {menuSpace.canAdminister ? (
            <button
              type="button"
              className="block w-full cursor-pointer px-3 py-1.5 text-left text-sm hover:bg-stone-100"
              onClick={() => {
                setRenamingId(menuSpace.id);
                setRenameValue(menuSpace.name);
                setMenu(null);
              }}
            >
              Переименовать
            </button>
          ) : null}
          <button
            type="button"
            className="block w-full cursor-pointer px-3 py-1.5 text-left text-sm hover:bg-stone-100"
            onClick={() => {
              setCollapsed((current) => {
                const next = new Set(current);
                next.delete(menuSpace.id);
                return next;
              });
              setProjectDraft({ spaceId: menuSpace.id, name: "" });
              setMenu(null);
            }}
          >
            Создать проект
          </button>
          {canEdit ? (
            <button
              type="button"
              className="block w-full cursor-pointer px-3 py-1.5 text-left text-sm hover:bg-stone-100"
              onClick={() => {
                setMembersSpace(menuSpace);
                setMenu(null);
              }}
            >
              Пользователи
            </button>
          ) : null}
          {menuSpace.canAdminister ? (
            <button
              type="button"
              className="block w-full cursor-pointer px-3 py-1.5 text-left text-sm text-red-700 hover:bg-stone-100"
              onClick={() => void removeSpace(menuSpace)}
            >
              Удалить
            </button>
          ) : null}
        </div>
      ) : null}
      {menu?.kind === "project" && menuProject ? (
        <div
          ref={menuRef}
          className="fixed z-50 w-44 rounded-md border border-stone-200 bg-white py-1 shadow-lg"
          style={{ left: menu.x, top: menu.y }}
        >
          <button
            type="button"
            className="block w-full cursor-pointer px-3 py-1.5 text-left text-sm hover:bg-stone-100"
            onClick={() => {
              setRenamingProjectId(menuProject.id);
              setRenameValue(menuProject.name);
              setMenu(null);
            }}
          >
            Переименовать
          </button>
          <button
            type="button"
            className="block w-full cursor-pointer px-3 py-1.5 text-left text-sm hover:bg-stone-100"
            onClick={() => {
              setMovingProject({ spaceId: menu.spaceId, project: { id: menuProject.id, name: menuProject.name } });
              setMenu(null);
            }}
          >
            Переместить
          </button>
          <button
            type="button"
            className="block w-full cursor-pointer px-3 py-1.5 text-left text-sm text-red-700 hover:bg-stone-100"
            onClick={() => void removeProject(menu.spaceId, menuProject)}
          >
            Удалить
          </button>
        </div>
      ) : null}
      {movingProject ? (
        <ProjectMoveDialog
          project={movingProject.project}
          spaceId={movingProject.spaceId}
          nav={spaces}
          onClose={() => setMovingProject(null)}
          onMoved={afterProjectMoved}
        />
      ) : null}
      {membersSpace ? <SpaceMembersDialog space={membersSpace} users={users} onClose={() => setMembersSpace(null)} /> : null}
      {manageUsers ? (
        <UserManagementDialog
          users={users}
          teams={teams}
          currentUserId={users.find((user) => user.email.toLowerCase() === storageUser?.toLowerCase())?.id}
          initialUserId={manageUsers.userId}
          onClose={() => setManageUsers(null)}
        />
      ) : null}
    </div>
  );
}

function defaultCollapsed(nav: NavSpace[], currentProjectId?: string) {
  return new Set(
    nav.filter((space) => !space.projects.some((project) => project.id === currentProjectId)).map((space) => space.id),
  );
}
