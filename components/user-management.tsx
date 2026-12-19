"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { UserHover } from "@/components/user-hover";
import { assignableUsers, userRoleLabel } from "@/lib/roles";
import type { DirectoryUser, ManagedUser, NavTeam } from "@/lib/types";

type Tab = "users" | "teams";

export function UserManagementDialog({
  users,
  teams,
  currentUserId,
  initialUserId,
  onClose,
}: {
  users: DirectoryUser[];
  teams: NavTeam[];
  currentUserId?: string;
  initialUserId?: string | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("users");
  const [items, setItems] = useState<ManagedUser[]>([]);
  const [teamItems, setTeamItems] = useState(teams);
  const [selectedId, setSelectedId] = useState<string | null>(initialUserId ?? users[0]?.id ?? null);
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(teams[0]?.id ?? null);
  const [query, setQuery] = useState("");
  const [nameDraft, setNameDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const response = await fetch("/api/users");
      if (cancelled) return;
      if (!response.ok) {
        setError("Не удалось загрузить пользователей");
        setLoading(false);
        return;
      }
      const data = (await response.json()) as { users: ManagedUser[]; teams: NavTeam[] };
      setItems(data.users);
      setTeamItems(data.teams);
      setSelectedId((current) => current ?? data.users[0]?.id ?? null);
      setSelectedTeamId((current) => current ?? data.teams[0]?.id ?? null);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const selected = items.find((user) => user.id === selectedId) ?? null;
  const selectedTeam = teamItems.find((team) => team.id === selectedTeamId) ?? null;

  useEffect(() => {
    setNameDraft(selected?.name ?? "");
  }, [selected?.id, selected?.name]);

  const needle = query.trim().toLowerCase();
  const visibleUsers = useMemo(
    () =>
      items.filter((user) => {
        if (!needle) return true;
        return user.name.toLowerCase().includes(needle) || user.email.toLowerCase().includes(needle);
      }),
    [items, needle],
  );
  const visibleTeams = useMemo(
    () => teamItems.filter((team) => !needle || team.name.toLowerCase().includes(needle)),
    [teamItems, needle],
  );

  async function saveName() {
    if (!selected) return;
    const name = nameDraft.trim();
    if (!name || name === selected.name) {
      setNameDraft(selected.name);
      return;
    }
    setPending(true);
    const response = await fetch(`/api/users/${selected.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    setPending(false);
    if (!response.ok) {
      setError("Не удалось изменить имя");
      setNameDraft(selected.name);
      return;
    }
    const updated = (await response.json()) as DirectoryUser;
    setItems((current) => current.map((user) => (user.id === updated.id ? { ...user, name: updated.name } : user)));
    setTeamItems((current) =>
      current.map((team) => ({
        ...team,
        members: team.members.map((member) => (member.id === updated.id ? { ...member, name: updated.name } : member)),
      })),
    );
    setError("");
    router.refresh();
  }

  async function toggleBlocked() {
    if (!selected || selected.admin || selected.id === currentUserId) return;
    const blocked = !selected.blocked;
    if (blocked && !window.confirm(`Заблокировать ${selected.name}? Пользователь не сможет войти в Planner.`)) return;
    setPending(true);
    const response = await fetch(`/api/users/${selected.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ blocked }),
    });
    setPending(false);
    if (!response.ok) {
      setError(blocked ? "Не удалось заблокировать пользователя" : "Не удалось разблокировать пользователя");
      return;
    }
    setItems((current) => current.map((user) => (user.id === selected.id ? { ...user, blocked } : user)));
    setError("");
    router.refresh();
  }

  async function removeFromSpace(spaceId: string) {
    if (!selected) return;
    setPending(true);
    const response = await fetch(`/api/spaces/${spaceId}/members/${selected.id}`, { method: "DELETE" });
    setPending(false);
    if (!response.ok) {
      setError("Не удалось убрать пользователя из пространства");
      return;
    }
    setItems((current) =>
      current.map((user) =>
        user.id === selected.id ? { ...user, spaces: user.spaces.filter((space) => space.id !== spaceId) } : user,
      ),
    );
    setError("");
    router.refresh();
  }

  async function removeFromTeam(teamId: string, userId = selected?.id) {
    if (!userId) return;
    setPending(true);
    const response = await fetch(`/api/teams/${teamId}/members/${userId}`, { method: "DELETE" });
    setPending(false);
    if (!response.ok) {
      setError("Не удалось убрать пользователя из команды");
      return;
    }
    setItems((current) =>
      current.map((user) => (user.id === userId ? { ...user, teams: user.teams.filter((team) => team.id !== teamId) } : user)),
    );
    setTeamItems((current) =>
      current.map((team) => (team.id === teamId ? { ...team, members: team.members.filter((member) => member.id !== userId) } : team)),
    );
    setError("");
    router.refresh();
  }

  async function addToTeam(teamId: string, user: DirectoryUser) {
    setPending(true);
    const response = await fetch(`/api/teams/${teamId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: user.id }),
    });
    setPending(false);
    if (!response.ok) {
      setError("Не удалось добавить пользователя");
      return;
    }
    setTeamItems((current) =>
      current.map((team) =>
        team.id === teamId && !team.members.some((member) => member.id === user.id)
          ? { ...team, members: [...team.members, { id: user.id, name: user.name, email: user.email }] }
          : team,
      ),
    );
    setItems((current) =>
      current.map((item) =>
        item.id === user.id && !item.teams.some((team) => team.id === teamId)
          ? { ...item, teams: [...item.teams, { id: teamId, name: teamItems.find((team) => team.id === teamId)?.name ?? "" }] }
          : item,
      ),
    );
    setError("");
    router.refresh();
  }

  const directory = items.length > 0 ? items : users;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/20 p-6" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-labelledby="user-management-title"
        className="flex h-[min(80vh,720px)] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-stone-200 bg-white shadow-lg"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-stone-200 px-4 py-3">
          <div>
            <h2 id="user-management-title" className="text-sm font-semibold text-stone-900">
              User / Team Management
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">Пользователи, пространства, команды и блокировка.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-md px-2 py-1 text-sm text-stone-500 hover:bg-stone-100">
            Закрыть
          </button>
        </div>
        <div className="flex items-center gap-2 border-b border-stone-200 px-4 py-2">
          <button
            type="button"
            onClick={() => setTab("users")}
            className={`rounded-md px-2.5 py-1 text-sm ${tab === "users" ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-100"}`}
          >
            Users
          </button>
          <button
            type="button"
            onClick={() => setTab("teams")}
            className={`rounded-md px-2.5 py-1 text-sm ${tab === "teams" ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-100"}`}
          >
            Teams
          </button>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={tab === "users" ? "Имя или почта" : "Команда"}
            aria-label="Поиск"
            className="ml-auto w-56 rounded-md border border-stone-300 px-2 py-1 text-sm"
          />
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-[240px_1fr]">
          <div className="min-h-0 overflow-auto border-r border-stone-200 p-2">
            {loading ? <p className="px-2 py-1 text-sm text-stone-400">Загрузка…</p> : null}
            {tab === "users"
              ? visibleUsers.map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(user.id);
                      setNameDraft(user.name);
                    }}
                    className={`mb-0.5 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm ${
                      selectedId === user.id ? "bg-lime-100 text-lime-950" : "text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    <UserHover user={user} className="min-w-0 flex-1">
                      <span className={`block truncate ${user.blocked ? "text-stone-400 line-through" : ""}`}>{user.name}</span>
                    </UserHover>
                    {user.blocked ? <span className="shrink-0 text-[10px] uppercase tracking-wide text-red-600">блок</span> : null}
                  </button>
                ))
              : visibleTeams.map((team) => (
                  <button
                    key={team.id}
                    type="button"
                    onClick={() => setSelectedTeamId(team.id)}
                    className={`mb-0.5 flex w-full items-center rounded-md px-2 py-1.5 text-left text-sm ${
                      selectedTeamId === team.id ? "bg-lime-100 text-lime-950" : "text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate">{team.name}</span>
                    <span className="text-xs text-stone-400">{team.members.length}</span>
                  </button>
                ))}
          </div>
          <div className="min-h-0 overflow-auto p-4">
            {tab === "users" && selected ? (
              <div className="space-y-5">
                <section>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-400">Персональные данные</h3>
                  <dl className="mt-3 space-y-3 text-sm">
                    <div>
                      <dt className="text-stone-500">Имя</dt>
                      <dd className="mt-1">
                        <input
                          key={selected.id}
                          value={nameDraft}
                          onChange={(event) => setNameDraft(event.target.value)}
                          onBlur={() => void saveName()}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              void saveName();
                            }
                          }}
                          className="w-full rounded-md border border-stone-300 px-2 py-1"
                        />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">Email</dt>
                      <dd className="mt-1 rounded-md bg-stone-100 px-3 py-2">{selected.email}</dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">Роль</dt>
                      <dd className="mt-1">{userRoleLabel(selected.email)}</dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">Вход</dt>
                      <dd className="mt-1">{selected.fromGoogle ? "Google" : "Приглашение"}</dd>
                    </div>
                    {selected.createdAt ? (
                      <div>
                        <dt className="text-stone-500">Создан</dt>
                        <dd className="mt-1">{selected.createdAt}</dd>
                      </div>
                    ) : null}
                    <div>
                      <dt className="text-stone-500">Статус</dt>
                      <dd className="mt-1">{selected.blocked ? "Заблокирован" : "Активен"}</dd>
                    </div>
                  </dl>
                </section>
                <section>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-400">Spaces</h3>
                  {selected.spaces.length === 0 ? <p className="mt-2 text-sm text-stone-400">Не участвует в пространствах</p> : null}
                  <ul className="mt-2 divide-y divide-stone-100 rounded-md border border-stone-200">
                    {selected.spaces.map((space) => (
                      <li key={space.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                        <span className="min-w-0 flex-1 truncate">{space.name}</span>
                        <span className="text-[10px] uppercase tracking-wide text-stone-400">
                          {space.role === "owner" ? "владелец" : "участник"}
                        </span>
                        {space.role === "member" ? (
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => void removeFromSpace(space.id)}
                            className="rounded px-1.5 text-stone-400 hover:bg-stone-100 hover:text-red-700"
                            aria-label={`Убрать из ${space.name}`}
                          >
                            ×
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
                <section>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-400">Teams</h3>
                  {selected.teams.length === 0 ? <p className="mt-2 text-sm text-stone-400">Не состоит в командах</p> : null}
                  <ul className="mt-2 divide-y divide-stone-100 rounded-md border border-stone-200">
                    {selected.teams.map((team) => (
                      <li key={team.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                        <span className="min-w-0 flex-1 truncate">{team.name}</span>
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => void removeFromTeam(team.id)}
                          className="rounded px-1.5 text-stone-400 hover:bg-stone-100 hover:text-red-700"
                          aria-label={`Убрать из ${team.name}`}
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
                {selected.admin || selected.id === currentUserId ? (
                  <p className="text-xs text-stone-400">Администратора и свой аккаунт заблокировать нельзя.</p>
                ) : (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => void toggleBlocked()}
                    className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                      selected.blocked ? "bg-stone-900 text-white" : "bg-red-700 text-white"
                    }`}
                  >
                    {selected.blocked ? "Разблокировать" : "Заблокировать"}
                  </button>
                )}
              </div>
            ) : null}
            {tab === "teams" && selectedTeam ? (
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-stone-900">{selectedTeam.name}</h3>
                  <p className="text-xs text-stone-500">{selectedTeam.members.length} участников</p>
                </div>
                <ul className="divide-y divide-stone-100 rounded-md border border-stone-200">
                  {selectedTeam.members.map((member) => {
                    const user = directory.find((item) => item.id === member.id);
                    return (
                      <li key={member.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                        <UserHover user={user ?? member} className="min-w-0 flex-1">
                          <span className="block truncate">{member.name}</span>
                        </UserHover>
                        <span className="max-w-[40%] truncate text-xs text-stone-400">{member.email}</span>
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => void removeFromTeam(selectedTeam.id, member.id)}
                          className="rounded px-1.5 text-stone-400 hover:bg-stone-100 hover:text-red-700"
                          aria-label="Убрать из команды"
                        >
                          ×
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-stone-400">Добавить</h4>
                  <div className="mt-2 max-h-48 overflow-auto rounded-md border border-stone-200">
                    {assignableUsers(directory)
                      .filter((user) => !selectedTeam.members.some((member) => member.id === user.id))
                      .map((user) => (
                        <button
                          key={user.id}
                          type="button"
                          disabled={pending}
                          onClick={() => void addToTeam(selectedTeam.id, user)}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-stone-100"
                        >
                          <UserHover user={user} className="min-w-0 flex-1">
                            <span className="block truncate">+ {user.name}</span>
                          </UserHover>
                          <span className="truncate text-xs text-stone-400">{user.email}</span>
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            ) : null}
            {!loading && tab === "users" && !selected ? <p className="text-sm text-stone-400">Выберите пользователя</p> : null}
            {!loading && tab === "teams" && !selectedTeam ? <p className="text-sm text-stone-400">Команд пока нет</p> : null}
          </div>
        </div>
        {error ? <p className="border-t border-stone-200 px-4 py-2 text-xs text-red-700">{error}</p> : null}
      </div>
    </div>
  );
}
