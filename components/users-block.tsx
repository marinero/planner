"use client";

import { useEffect, useState } from "react";
import { UserHover } from "@/components/user-hover";
import type { DirectoryUser } from "@/lib/types";

export function UsersBlock({
  users,
  currentEmail,
  canEdit = false,
  onManage,
}: {
  users: DirectoryUser[];
  currentEmail?: string;
  canEdit?: boolean;
  onManage?: (userId?: string) => void;
}) {
  const [items, setItems] = useState(users);

  useEffect(() => setItems(users), [users]);

  return (
    <section className="mt-3 min-h-28 rounded-md border border-stone-200 p-1">
      <div className="flex items-center justify-between px-2 py-1">
        <h2 className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">Users</h2>
        {canEdit && onManage ? (
          <button
            type="button"
            aria-label="User / Team Management"
            title="User / Team Management"
            onClick={() => onManage()}
            className="rounded px-1.5 text-sm leading-none text-stone-500 hover:bg-stone-100 hover:text-stone-900"
          >
            •••
          </button>
        ) : null}
      </div>
      {items.map((user) => {
        const self = currentEmail?.toLowerCase() === user.email.toLowerCase();
        const row = (
          <>
            <span className={`min-w-0 flex-1 truncate ${user.blocked ? "text-stone-400 line-through" : ""}`}>{user.name}</span>
            {self ? <span className="shrink-0 text-[10px] uppercase tracking-wide text-stone-400">вы</span> : null}
            {user.blocked ? <span className="shrink-0 text-[10px] uppercase tracking-wide text-red-600">блок</span> : null}
          </>
        );
        return canEdit && onManage ? (
          <UserHover key={user.id} user={user} className="block">
            <button
              type="button"
              onClick={() => onManage(user.id)}
              className="flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1 text-left text-sm text-stone-700 hover:bg-stone-100"
            >
              {row}
            </button>
          </UserHover>
        ) : (
          <UserHover key={user.id} user={user} className="block">
            <div className="flex w-full min-w-0 items-center gap-2 px-2 py-1 text-sm text-stone-700">{row}</div>
          </UserHover>
        );
      })}
    </section>
  );
}
