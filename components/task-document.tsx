"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DateCell } from "@/components/date-cell";
import { FlagChoice } from "@/components/flag-picker";
import { DescriptionEditor } from "@/components/description-editor";
import { StatusBadge } from "@/components/status-badge";
import { StatusPicker } from "@/components/status-picker";
import { UserHover } from "@/components/user-hover";
import { datesAfterPick, datesForKind, formatRu } from "@/lib/dates";
import { assignableUsers } from "@/lib/roles";
import { statusPaint } from "@/lib/status";
import type { DirectoryUser, NavTeam, TaskAssigneeLink, TaskRecord } from "@/lib/types";

export function TaskDocument({
  task,
  children,
  users,
  teams,
  links,
  canEdit = false,
}: {
  task: TaskRecord;
  children: TaskRecord[];
  users: DirectoryUser[];
  teams: NavTeam[];
  links: TaskAssigneeLink[];
  canEdit?: boolean;
}) {
  const router = useRouter();
  const [assigned, setAssigned] = useState(links);
  const [picking, setPicking] = useState(false);
  const [name, setName] = useState(task.name);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(task.name);
  const [status, setStatus] = useState(task.status);
  const [statusColor, setStatusColor] = useState(task.statusColor);
  const [startDate, setStartDate] = useState(task.startDate);
  const [endDate, setEndDate] = useState(task.endDate);
  const [urgent, setUrgent] = useState(task.urgent);
  const [important, setImportant] = useState(task.important);
  const [kind, setKind] = useState(task.kind);
  const [markdown, setMarkdown] = useState(task.markdownDescription);
  const skipNameBlur = useRef(false);
  const liveLoaded = useRef(false);

  useEffect(() => {
    liveLoaded.current = false;
  }, [task.id]);

  useEffect(() => {
    if (liveLoaded.current) return;
    setName(task.name);
    setNameDraft(task.name);
    setStatus(task.status);
    setStatusColor(task.statusColor);
    setStartDate(task.startDate);
    setEndDate(task.endDate);
    setUrgent(task.urgent);
    setImportant(task.important);
    setKind(task.kind);
    setMarkdown(task.markdownDescription);
  }, [task]);

  useEffect(() => {
    let cancel = false;
    async function loadTask() {
      const response = await fetch(`/api/tasks/${task.id}`, { cache: "no-store" });
      if (!response.ok) return;
      const fresh = (await response.json()) as TaskRecord;
      if (cancel || !fresh?.id) return;
      liveLoaded.current = true;
      setName(fresh.name);
      setNameDraft(fresh.name);
      setStatus(fresh.status);
      setStatusColor(fresh.statusColor);
      setStartDate(fresh.startDate);
      setEndDate(fresh.endDate);
      setUrgent(fresh.urgent);
      setImportant(fresh.important);
      setKind(fresh.kind);
      setMarkdown(fresh.markdownDescription);
    }
    void loadTask();
    function onShow() {
      void loadTask();
    }
    window.addEventListener("pageshow", onShow);
    window.addEventListener("popstate", onShow);
    return () => {
      cancel = true;
      window.removeEventListener("pageshow", onShow);
      window.removeEventListener("popstate", onShow);
    };
  }, [task.id]);
  const fields: [string, string][] = [
    ["Приоритет", task.priority ?? ""],
    ["Теги", task.tags.join(", ")],
    ["Оценка", task.timeEstimateMinutes == null ? "" : `${Math.round(task.timeEstimateMinutes / 60)} ч`],
    ...Object.entries(task.customFields),
  ];
  const linkedUserNames = new Set(assigned.filter((link) => link.kind === "user").map((link) => link.name.trim().toLowerCase()));
  const imported = task.assignees.map((person) => person.name).filter((name) => name && !linkedUserNames.has(name.trim().toLowerCase()));
  const freeUsers = assignableUsers(users).filter((user) => !assigned.some((link) => link.kind === "user" && link.id === user.id));
  const freeTeams = teams.filter((team) => !assigned.some((link) => link.kind === "team" && link.id === team.id));

  async function addAssignee(kind: "user" | "team", id: string) {
    const response = await fetch(`/api/tasks/${task.id}/assignees`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, id }),
    });
    if (!response.ok) return;
    const link = (await response.json()) as TaskAssigneeLink;
    setAssigned((current) => (current.some((item) => item.kind === link.kind && item.id === link.id) ? current : [...current, link]));
    setPicking(false);
  }

  async function removeAssignee(link: TaskAssigneeLink) {
    const response = await fetch(`/api/tasks/${task.id}/assignees?kind=${link.kind}&id=${link.id}`, { method: "DELETE" });
    if (!response.ok) return;
    setAssigned((current) => current.filter((item) => !(item.kind === link.kind && item.id === link.id)));
  }

  async function saveName() {
    const next = nameDraft.trim();
    if (!next || next === name) {
      setEditingName(false);
      setNameDraft(name);
      return;
    }
    setName(next);
    setEditingName(false);
    const response = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: next }),
    });
    if (!response.ok) {
      setName(name);
      setNameDraft(name);
      return;
    }
    router.refresh();
  }

  async function saveStatus(next: string) {
    const paint = statusPaint(next);
    const previous = status;
    const previousColor = statusColor;
    setStatus(paint.status);
    setStatusColor(paint.color);
    const response = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: paint.status }),
    });
    if (!response.ok) {
      setStatus(previous);
      setStatusColor(previousColor);
    }
  }

  async function saveFlag(field: "urgent" | "important", value: boolean) {
    const previous = field === "urgent" ? urgent : important;
    if (field === "urgent") setUrgent(value);
    else setImportant(value);
    const response = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: value }),
    });
    if (!response.ok) {
      if (field === "urgent") setUrgent(previous);
      else setImportant(previous);
    }
  }

  async function saveKind(next: "task" | "milestone") {
    if (next === kind) return;
    const previous = { kind, startDate, endDate };
    const dates = datesForKind(next, startDate, endDate);
    setKind(next);
    setStartDate(dates.startDate);
    setEndDate(dates.endDate);
    const response = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: next }),
    });
    if (!response.ok) {
      setKind(previous.kind);
      setStartDate(previous.startDate);
      setEndDate(previous.endDate);
      return;
    }
    router.refresh();
  }

  async function saveDates(field: "start" | "end", iso: string | null) {
    const next = datesAfterPick({ kind, startDate, endDate, children: [] }, field, iso);
    if (!next) return;
    const previous = { startDate, endDate };
    setStartDate(next.startDate);
    setEndDate(next.endDate);
    const response = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
    if (!response.ok) {
      setStartDate(previous.startDate);
      setEndDate(previous.endDate);
    }
  }

  return (
    <div className="h-full overflow-auto bg-white">
      <div className="mx-auto max-w-4xl px-6 py-6">
        <Link href={`/projects/${task.projectId}`} className="block w-fit text-sm text-stone-500 hover:underline">
          ← К проекту
        </Link>
        <div className="mt-3 flex min-h-8 w-full items-center rounded-md bg-stone-100 px-2.5 py-1" title={name}>
          {canEdit && editingName ? (
            <form
              className="min-w-0 flex-1"
              onSubmit={(event) => {
                event.preventDefault();
                void saveName();
              }}
            >
              <input
                autoFocus
                value={nameDraft}
                onChange={(event) => setNameDraft(event.target.value)}
                onBlur={() => {
                  if (skipNameBlur.current) {
                    skipNameBlur.current = false;
                    return;
                  }
                  void saveName();
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    skipNameBlur.current = true;
                    setNameDraft(name);
                    setEditingName(false);
                  }
                }}
                aria-label="Название"
                className="w-full bg-transparent text-base font-semibold outline-none"
              />
            </form>
          ) : canEdit ? (
            <button type="button" onClick={() => { setNameDraft(name); setEditingName(true); }} className="min-w-0 flex-1 truncate text-left text-base font-semibold hover:underline">
              {name}
            </button>
          ) : (
            <h2 className="min-w-0 flex-1 truncate text-base font-semibold">{name}</h2>
          )}
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm md:grid-cols-3">
          <div>
            <dt className="text-xs text-stone-500">Тип</dt>
            <dd className="mt-1">
              <FlagChoice
                value={kind === "task"}
                yes="Задача"
                no="Веха"
                canEdit={canEdit}
                onChange={(isTask) => void saveKind(isTask ? "task" : "milestone")}
              />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">{kind === "milestone" ? "Дата" : "Начало"}</dt>
            <dd className="mt-1">
              {canEdit ? (
                <DateCell value={kind === "milestone" ? startDate || endDate : startDate} onPick={(iso) => void saveDates("start", iso)} />
              ) : (
                formatRu(kind === "milestone" ? startDate || endDate : startDate) || "—"
              )}
            </dd>
          </div>
          {kind === "milestone" ? null : (
            <div>
              <dt className="text-xs text-stone-500">Конец</dt>
              <dd className="mt-1">{canEdit ? <DateCell value={endDate} onPick={(iso) => void saveDates("end", iso)} /> : formatRu(endDate) || "—"}</dd>
            </div>
          )}
          {fields
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-stone-500">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          <div>
            <dt className="text-xs text-stone-500">Срочность</dt>
            <dd className="mt-1">
              <FlagChoice value={urgent} yes="Срочная" no="Не срочная" canEdit={canEdit} onChange={(value) => void saveFlag("urgent", value)} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Важность</dt>
            <dd className="mt-1">
              <FlagChoice value={important} yes="Важная" no="Не важная" canEdit={canEdit} onChange={(value) => void saveFlag("important", value)} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Статус</dt>
            <dd className="mt-1">
              {canEdit ? (
                <StatusPicker status={status} color={statusColor} onChange={(next) => void saveStatus(next)} />
              ) : (
                <StatusBadge status={status} color={statusColor} />
              )}
            </dd>
          </div>
          <div className="col-span-2 md:col-span-3">
            <dt className="text-xs text-stone-500">Исполнители</dt>
            <dd className="mt-1 flex flex-wrap items-center gap-1">
              {imported.map((person) => (
                <span key={person} className="rounded bg-stone-100 px-2 py-0.5 text-xs text-stone-700">
                  {person}
                </span>
              ))}
              {assigned.map((link) => {
                const user = link.kind === "user" ? users.find((item) => item.id === link.id) : undefined;
                const chip = (
                <span key={`${link.kind}:${link.id}`} className="inline-flex items-center gap-1 rounded bg-lime-100 px-2 py-0.5 text-xs text-lime-950">
                  {link.kind === "team" ? "Команда" : "Пользователь"}: {link.name}
                  {canEdit ? (
                    <button type="button" aria-label="Убрать исполнителя" onClick={() => void removeAssignee(link)} className="text-stone-500 hover:text-red-700">
                      ×
                    </button>
                  ) : null}
                </span>
                );
                return user ? (
                  <UserHover key={`${link.kind}:${link.id}`} user={user}>
                    {chip}
                  </UserHover>
                ) : (
                  chip
                );
              })}
              {canEdit ? (
                <button type="button" onClick={() => setPicking((current) => !current)} className="rounded px-2 py-0.5 text-xs text-stone-500 hover:bg-stone-100">
                  + Добавить
                </button>
              ) : null}
              {canEdit && picking ? (
                <div className="w-full rounded-md border border-stone-200 bg-white p-1 shadow-sm">
                  {freeUsers.map((user) => (
                    <UserHover key={user.id} user={user} className="block">
                      <button type="button" onClick={() => void addAssignee("user", user.id)} className="block w-full rounded px-2 py-1 text-left text-sm hover:bg-stone-100">
                        Пользователь: {user.name}
                      </button>
                    </UserHover>
                  ))}
                  {freeTeams.map((team) => (
                    <button key={team.id} type="button" onClick={() => void addAssignee("team", team.id)} className="block w-full rounded px-2 py-1 text-left text-sm hover:bg-stone-100">
                      Команда: {team.name}
                    </button>
                  ))}
                  {freeUsers.length === 0 && freeTeams.length === 0 ? <p className="px-2 py-1 text-xs text-stone-500">Добавьте пользователя в Teams</p> : null}
                </div>
              ) : null}
            </dd>
          </div>
        </dl>
        <DescriptionEditor key={task.id} taskId={task.id} markdown={markdown} editable={canEdit} />
        {task.checklists.length > 0 ? (
          <section className="mt-8 space-y-4">
            {task.checklists.map((list) => (
              <div key={list.name}>
                <h3 className="text-sm font-medium text-stone-500">{list.name}</h3>
                <ul className="mt-1 text-sm">
                  {list.items.map((item) => (
                    <li key={item.name}>
                      {item.resolved ? "☑" : "☐"} {item.name}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ) : null}
        {task.attachments.length > 0 ? (
          <section className="mt-8">
            <h3 className="text-sm font-medium text-stone-500">Вложения</h3>
            <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {task.attachments.map((file) => {
                const src = file.path;
                const image = Boolean(src && /\.(png|jpe?g|gif|webp|avif)(\?|$)/i.test(src));
                return (
                  <li key={src || file.name} className="overflow-hidden rounded-lg border border-stone-200 bg-white">
                    {image && src ? (
                      <a href={src} target="_blank" rel="noreferrer" className="block">
                        <img src={src} alt={file.name} className="h-36 w-full object-contain" />
                      </a>
                    ) : src ? (
                      <a href={src} target="_blank" rel="noreferrer" className="block px-3 py-2 text-sm text-blue-700 underline">
                        {file.name}
                      </a>
                    ) : (
                      <span className="block px-3 py-2 text-sm">{file.name}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
        {children.length > 0 ? (
          <section className="mt-8">
            <h3 className="text-sm font-medium text-stone-500">Вложенные задачи</h3>
            <ul className="mt-2 divide-y divide-stone-100 border-y border-stone-200">
              {children.map((child) => (
                <li key={child.id}>
                  <Link href={`/tasks/${child.id}`} className="block py-2 hover:bg-stone-50">
                    {child.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}
