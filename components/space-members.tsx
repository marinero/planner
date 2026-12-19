"use client";

import { useEffect, useState } from "react";
import { UserHover } from "@/components/user-hover";
import type { DirectoryUser } from "@/lib/types";

export function SpaceMembersDialog({
  space,
  users,
  onClose,
}: {
  space: { id: string; name: string };
  users: DirectoryUser[];
  onClose: () => void;
}) {
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [memberIds, setMemberIds] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const response = await fetch(`/api/spaces/${space.id}/members`);
      if (cancelled) return;
      if (!response.ok) {
        setError("Не удалось загрузить пользователей");
        setLoading(false);
        return;
      }
      const data = (await response.json()) as { ownerId: string; memberIds: string[] };
      setOwnerId(data.ownerId);
      setMemberIds(new Set(data.memberIds));
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [space.id]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function toggle(user: DirectoryUser) {
    if (pending.has(user.id) || user.id === ownerId) return;
    const included = memberIds.has(user.id);
    setPending((current) => new Set(current).add(user.id));
    setMemberIds((current) => {
      const next = new Set(current);
      if (included) next.delete(user.id);
      else next.add(user.id);
      return next;
    });
    const response = await fetch(
      included ? `/api/spaces/${space.id}/members/${user.id}` : `/api/spaces/${space.id}/members`,
      included
        ? { method: "DELETE" }
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: user.id }),
          },
    );
    setPending((current) => {
      const next = new Set(current);
      next.delete(user.id);
      return next;
    });
    if (!response.ok) {
      setMemberIds((current) => {
        const next = new Set(current);
        if (included) next.add(user.id);
        else next.delete(user.id);
        return next;
      });
      setError(included ? "Не удалось убрать пользователя" : "Не удалось добавить пользователя");
      return;
    }
    setError("");
  }

  const needle = query.trim().toLowerCase();
  const visible = users.filter((user) => {
    if (user.blocked && user.id !== ownerId && !memberIds.has(user.id)) return false;
    if (!needle) return true;
    return user.name.toLowerCase().includes(needle) || user.email.toLowerCase().includes(needle);
  });
  const owner = visible.find((user) => user.id === ownerId);
  const others = visible.filter((user) => user.id !== ownerId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/20 p-6" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-labelledby="space-members-title"
        className="flex max-h-[70vh] w-full max-w-md flex-col rounded-lg border border-stone-200 bg-white shadow-lg"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="border-b border-stone-200 px-4 py-3">
          <h2 id="space-members-title" className="text-sm font-semibold text-stone-900">
            Пользователи
          </h2>
          <p className="mt-0.5 truncate text-xs text-stone-500">{space.name}</p>
          <p className="mt-1 text-xs text-stone-500">Отмеченные видят это пространство.</p>
        </div>
        <div className="border-b border-stone-200 px-4 py-2">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Имя или почта"
            aria-label="Найти пользователя"
            className="w-full rounded-md border border-stone-300 px-2 py-1 text-sm"
          />
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-2 py-2">
          {loading ? <p className="px-2 py-1 text-sm text-stone-400">Загрузка…</p> : null}
          {!loading && owner ? (
            <div className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-stone-700">
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-lime-700 bg-lime-600 text-[10px] text-white">✓</span>
              <UserHover user={owner} className="min-w-0 flex-1">
                <span className="block truncate">{owner.name}</span>
              </UserHover>
              <span className="shrink-0 text-[10px] uppercase tracking-wide text-stone-400">владелец</span>
            </div>
          ) : null}
          {!loading
            ? others.map((user) => {
                const on = memberIds.has(user.id);
                return (
                  <button
                    key={user.id}
                    type="button"
                    disabled={pending.has(user.id)}
                    onClick={() => void toggle(user)}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-stone-700 hover:bg-stone-100 disabled:opacity-60"
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${
                        on ? "border-lime-700 bg-lime-600 text-white" : "border-stone-300 bg-white text-transparent"
                      }`}
                    >
                      ✓
                    </span>
                    <UserHover user={user} className="min-w-0 flex-1">
                      <span className="block truncate">{user.name}</span>
                    </UserHover>
                    <span className="max-w-[46%] shrink-0 truncate text-xs text-stone-400">{user.email}</span>
                  </button>
                );
              })
            : null}
          {!loading && !owner && others.length === 0 ? <p className="px-2 py-1 text-sm text-stone-400">Никого не нашлось</p> : null}
        </div>
        {error ? <p className="px-4 pb-2 text-xs text-red-700">{error}</p> : null}
        <div className="flex justify-end border-t border-stone-200 px-4 py-2">
          <button type="button" onClick={onClose} className="rounded-md px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-100">
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}
