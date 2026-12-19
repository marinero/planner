"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { userRoleLabel } from "@/lib/roles";

export type HoverUser = {
  name: string;
  email: string;
  admin?: boolean;
  blocked?: boolean;
};

export function UserHover({
  user,
  children,
  className,
}: {
  user: HoverUser;
  children: React.ReactNode;
  className?: string;
}) {
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const admin = Boolean(user.admin) || userRoleLabel(user.email) === "Администратор";
  const role = admin ? "Администратор" : "Пользователь";

  useEffect(() => {
    if (!open) return;
    function hide() {
      setOpen(false);
    }
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [open]);

  function show() {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const width = 240;
    const height = 78;
    const right = rect.right + 8;
    const x = right + width <= window.innerWidth - 8 ? right : Math.max(8, rect.left - width - 8);
    const y = Math.max(8, Math.min(rect.top, window.innerHeight - height - 8));
    setPos({ x, y });
    setOpen(true);
  }

  return (
    <span
      ref={ref}
      className={className ?? "min-w-0"}
      onMouseEnter={show}
      onMouseLeave={() => setOpen(false)}
      onFocus={show}
      onBlur={() => setOpen(false)}
      aria-describedby={open ? id : undefined}
    >
      {children}
      {open
        ? createPortal(
            <span
              id={id}
              role="tooltip"
              className="pointer-events-none fixed z-[80] w-60 rounded-md border border-stone-200 bg-white px-3 py-2 text-left shadow-lg"
              style={{ left: pos.x, top: pos.y }}
            >
              <span className="block truncate text-sm font-medium text-stone-900">{user.name}</span>
              <span className="mt-0.5 block truncate text-xs text-stone-600">{user.email}</span>
              <span className={`mt-0.5 block text-xs font-medium ${admin ? "text-red-600" : "text-blue-600"}`}>
                {role}
                {user.blocked ? <span className="font-normal text-stone-500"> · заблокирован</span> : null}
              </span>
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}
