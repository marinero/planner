"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { DirectoryUser } from "@/lib/types";

export function UsersBlock({ users, currentEmail, canEdit = false }: { users: DirectoryUser[]; currentEmail?: string; canEdit?: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState(users);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const skipBlur = useRef(false);

  useEffect(() => setItems(users), [users]);

  function startEdit(user: DirectoryUser) {
    setEditingId(user.id);
    setDraft(user.name);
    setError("");
  }

  async function save(userId: string) {
    const name = draft.trim();
    const previous = items.find((user) => user.id === userId);
    if (!previous || !name || name === previous.name) {
      setEditingId(null);
      return;
    }
    setItems((current) => current.map((user) => (user.id === userId ? { ...user, name } : user)));
    setEditingId(null);
    const response = await fetch(`/api/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!response.ok) {
      setItems((current) => current.map((user) => (user.id === userId ? previous : user)));
      setError("Не удалось изменить имя");
      return;
    }
    setError("");
    router.refresh();
  }

  return (
    <section className="mt-3 min-h-28 rounded-md border border-stone-200 p-1">
      <div className="px-2 py-1">
        <h2 className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">Users</h2>
      </div>
      {items.map((user) => {
        const self = currentEmail?.toLowerCase() === user.email.toLowerCase();
        return editingId === user.id ? (
          <form
            key={user.id}
            className="px-1 pb-1"
            onSubmit={(event) => {
              event.preventDefault();
              void save(user.id);
            }}
          >
            <input
              autoFocus
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={() => {
                if (skipBlur.current) {
                  skipBlur.current = false;
                  return;
                }
                void save(user.id);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  skipBlur.current = true;
                  setEditingId(null);
                }
              }}
              aria-label="Имя пользователя"
              className="w-full rounded-md border border-stone-300 px-2 py-1 text-sm"
            />
          </form>
        ) : canEdit ? (
          <button
            key={user.id}
            type="button"
            onClick={() => startEdit(user)}
            className="flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1 text-left text-sm text-stone-700 hover:bg-stone-100"
            title={user.email}
          >
            <span className="min-w-0 flex-1 truncate">{user.name}</span>
            {self ? <span className="shrink-0 text-[10px] uppercase tracking-wide text-stone-400">вы</span> : null}
          </button>
        ) : (
          <div key={user.id} className="flex w-full min-w-0 items-center gap-2 px-2 py-1 text-sm text-stone-700" title={user.email}>
            <span className="min-w-0 flex-1 truncate">{user.name}</span>
            {self ? <span className="shrink-0 text-[10px] uppercase tracking-wide text-stone-400">вы</span> : null}
          </div>
        );
      })}
      {error ? <p className="px-2 pb-1 text-xs text-red-700">{error}</p> : null}
    </section>
  );
}
