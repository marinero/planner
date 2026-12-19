"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { UserHover } from "@/components/user-hover";
import { assignableUsers } from "@/lib/roles";
import type { DirectoryUser, NavTeam } from "@/lib/types";

export function TeamsBlock({ teams, users, canEdit = false }: { teams: NavTeam[]; users: DirectoryUser[]; canEdit?: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState(teams);
  const [directory, setDirectory] = useState(users);
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [adding, setAdding] = useState(false);
  const [teamName, setTeamName] = useState("");
  const [memberFor, setMemberFor] = useState<string | null>(null);
  const [personName, setPersonName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");

  useEffect(() => setItems(teams), [teams]);
  useEffect(() => setDirectory(users), [users]);

  async function submitTeam(event: React.FormEvent) {
    event.preventDefault();
    const name = teamName.trim();
    if (!name) return;
    const response = await fetch("/api/teams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!response.ok) {
      setError("Не удалось создать команду");
      return;
    }
    const created = (await response.json()) as { id: string; name: string };
    setItems((current) => [...current, { id: created.id, name: created.name, members: [] }]);
    setOpen((current) => new Set(current).add(created.id));
    setAdding(false);
    setTeamName("");
    setError("");
    router.refresh();
  }

  async function removeTeam(team: NavTeam) {
    if (!window.confirm(`Удалить команду «${team.name}»?`)) return;
    const response = await fetch(`/api/teams/${team.id}`, { method: "DELETE" });
    if (!response.ok) {
      setError("Не удалось удалить команду");
      return;
    }
    setItems((current) => current.filter((item) => item.id !== team.id));
    setError("");
    router.refresh();
  }

  async function addExisting(teamId: string, user: DirectoryUser) {
    const response = await fetch(`/api/teams/${teamId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: user.id }),
    });
    if (!response.ok) {
      setError("Не удалось добавить пользователя");
      return;
    }
    setItems((current) =>
      current.map((team) =>
        team.id === teamId && !team.members.some((member) => member.id === user.id)
          ? { ...team, members: [...team.members, { id: user.id, name: user.name, email: user.email }] }
          : team,
      ),
    );
    setError("");
    router.refresh();
  }

  async function submitMember(event: React.FormEvent, teamId: string) {
    event.preventDefault();
    const name = personName.trim();
    const address = email.trim();
    if (!name || !address.includes("@")) {
      setError("Нужны имя и почта");
      return;
    }
    const response = await fetch(`/api/teams/${teamId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email: address }),
    });
    if (!response.ok) {
      setError("Не удалось добавить пользователя");
      return;
    }
    const created = (await response.json()) as DirectoryUser;
    setDirectory((current) => (current.some((user) => user.id === created.id) ? current : [...current, created]));
    setItems((current) =>
      current.map((team) =>
        team.id === teamId && !team.members.some((member) => member.id === created.id)
          ? { ...team, members: [...team.members, { id: created.id, name: created.name, email: created.email }] }
          : team,
      ),
    );
    setPersonName("");
    setEmail("");
    setMemberFor(null);
    setError("");
    router.refresh();
  }

  async function removeMember(teamId: string, userId: string) {
    const response = await fetch(`/api/teams/${teamId}/members/${userId}`, { method: "DELETE" });
    if (!response.ok) {
      setError("Не удалось убрать пользователя");
      return;
    }
    setItems((current) =>
      current.map((team) =>
        team.id === teamId ? { ...team, members: team.members.filter((member) => member.id !== userId) } : team,
      ),
    );
    setError("");
    router.refresh();
  }

  return (
    <section className="mt-3 min-h-28 rounded-md border border-stone-200 p-1">
      <div className="flex items-center justify-between px-2 py-1">
        <h2 className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">Teams</h2>
        {canEdit ? (
        <button
          type="button"
          aria-label="Добавить команду"
          title="Добавить команду"
          onClick={() => {
            setAdding(true);
            setTeamName("");
          }}
          className="rounded px-1.5 text-lg leading-none text-stone-500 hover:bg-stone-100 hover:text-stone-900"
        >
          +
        </button>
        ) : null}
      </div>
      {adding ? (
        <form onSubmit={submitTeam} className="px-1 pb-1">
          <input
            autoFocus
            value={teamName}
            onChange={(event) => setTeamName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setAdding(false);
            }}
            placeholder="Название команды"
            className="w-full rounded-md border border-stone-300 px-2 py-1 text-sm"
          />
        </form>
      ) : null}
      {items.map((team) => {
        const expanded = open.has(team.id);
        const available = assignableUsers(directory).filter((user) => !team.members.some((member) => member.id === user.id));
        return (
          <div key={team.id} className="group">
            <div className="flex items-center">
              <button
                type="button"
                onClick={() =>
                  setOpen((current) => {
                    const next = new Set(current);
                    if (next.has(team.id)) next.delete(team.id);
                    else next.add(team.id);
                    return next;
                  })
                }
                className="flex min-w-0 flex-1 items-center gap-1 rounded-md px-2 py-1 text-left text-xs font-medium uppercase tracking-wide text-stone-500 hover:bg-stone-100"
              >
                <span className="w-3 shrink-0 text-stone-400">{expanded ? "▾" : "▸"}</span>
                <span className="truncate">{team.name}</span>
              </button>
              {canEdit ? (
              <button
                type="button"
                aria-label="Удалить команду"
                title="Удалить команду"
                onClick={() => void removeTeam(team)}
                className="rounded px-1.5 text-sm text-stone-400 opacity-0 hover:bg-stone-100 hover:text-red-700 group-hover:opacity-100"
              >
                ×
              </button>
              ) : null}
            </div>
            {expanded ? (
              <div className="pb-1 pl-6 pr-1">
                {team.members.map((member) => {
                  const user = directory.find((item) => item.id === member.id);
                  return (
                  <div key={member.id} className="flex items-center gap-1 py-0.5 text-sm text-stone-700">
                    <UserHover user={user ?? member} className="min-w-0 flex-1">
                      <span className="block truncate">{member.name}</span>
                    </UserHover>
                    {canEdit ? (
                    <button
                      type="button"
                      aria-label="Убрать из команды"
                      onClick={() => void removeMember(team.id, member.id)}
                      className="rounded px-1 text-stone-400 hover:bg-stone-100 hover:text-red-700"
                    >
                      ×
                    </button>
                    ) : null}
                  </div>
                  );
                })}
                {canEdit && memberFor === team.id ? (
                  <form onSubmit={(event) => void submitMember(event, team.id)} className="space-y-1 py-1">
                    <input
                      autoFocus
                      value={personName}
                      onChange={(event) => setPersonName(event.target.value)}
                      placeholder="Имя"
                      className="w-full rounded-md border border-stone-300 px-2 py-1 text-sm"
                    />
                    <input
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") setMemberFor(null);
                      }}
                      placeholder="Почта"
                      className="w-full rounded-md border border-stone-300 px-2 py-1 text-sm"
                    />
                  </form>
                ) : canEdit ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMemberFor(team.id);
                      setPersonName("");
                      setEmail("");
                    }}
                    className="py-1 text-xs text-stone-500 hover:text-stone-900"
                  >
                    + Пользователь
                  </button>
                ) : null}
                {canEdit && available.length > 0 ? (
                  <div className="max-h-28 overflow-auto">
                    {available.map((user) => (
                      <button
                        key={user.id}
                        type="button"
                        onClick={() => void addExisting(team.id, user)}
                        className="block w-full truncate rounded px-1 py-0.5 text-left text-xs text-stone-600 hover:bg-stone-100"
                      >
                        <UserHover user={user} className="block truncate">
                          + {user.name}
                          {user.fromGoogle ? " · Google" : ""}
                        </UserHover>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
      {error ? <p className="px-2 pb-1 text-xs text-red-700">{error}</p> : null}
    </section>
  );
}
