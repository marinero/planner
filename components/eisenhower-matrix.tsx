"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusDot } from "@/components/status-dot";
import { QUADRANTS, type MatrixQuadrant } from "@/lib/eisenhower";
import type { TaskRecord } from "@/lib/types";

const TONE: Record<MatrixQuadrant, string> = {
  do: "border-rose-200 bg-rose-50",
  schedule: "border-amber-200 bg-amber-50",
  delegate: "border-sky-200 bg-sky-50",
  eliminate: "border-stone-300 bg-white",
};

export function EisenhowerMatrix({
  tasks,
  canEdit,
  onClassify,
}: {
  tasks: TaskRecord[];
  canEdit: boolean;
  onClassify: (id: string, urgent: boolean | null, important: boolean | null) => void;
}) {
  const [over, setOver] = useState<string | null>(null);
  const inbox = tasks.filter((task) => task.urgent == null || task.important == null).sort(byName);

  function dragStart(event: React.DragEvent, id: string) {
    event.dataTransfer.setData("text/plain", id);
    event.dataTransfer.effectAllowed = "move";
  }

  function allow(event: React.DragEvent, key: string) {
    if (!canEdit) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (over !== key) setOver(key);
  }

  function leave(event: React.DragEvent, key: string) {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    setOver((current) => (current === key ? null : current));
  }

  function drop(event: React.DragEvent, urgent: boolean | null, important: boolean | null) {
    event.preventDefault();
    setOver(null);
    if (!canEdit) return;
    const id = event.dataTransfer.getData("text/plain");
    if (!id) return;
    const task = tasks.find((item) => item.id === id);
    if (!task || (task.urgent === urgent && task.important === important)) return;
    onClassify(id, urgent, important);
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#f4f5f7]">
      <section
        onDragOver={(event) => allow(event, "inbox")}
        onDragLeave={(event) => leave(event, "inbox")}
        onDrop={(event) => drop(event, null, null)}
        className={`shrink-0 border-b border-stone-200 px-3 py-2 ${over === "inbox" ? "bg-white ring-2 ring-inset ring-stone-900" : "bg-stone-50"}`}
      >
        <div className="mb-1 text-xs font-medium text-stone-500">Не размечено · {inbox.length}</div>
        <div className="flex max-h-28 flex-wrap gap-1.5 overflow-auto">
          {inbox.map((task) => (
            <TaskCard key={task.id} task={task} canEdit={canEdit} onDragStart={dragStart} />
          ))}
          {inbox.length === 0 ? <p className="py-1 text-xs text-stone-400">Все задачи стоят в матрице. Сюда можно вернуть задачу, чтобы снять метки.</p> : null}
        </div>
      </section>
      <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-2 p-2">
        {QUADRANTS.map((quadrant) => {
          const items = tasks.filter((task) => task.urgent === quadrant.urgent && task.important === quadrant.important).sort(byName);
          return (
            <section
              key={quadrant.id}
              onDragOver={(event) => allow(event, quadrant.id)}
              onDragLeave={(event) => leave(event, quadrant.id)}
              onDrop={(event) => drop(event, quadrant.urgent, quadrant.important)}
              className={`flex min-h-0 flex-col overflow-hidden rounded-lg border ${TONE[quadrant.id]} ${over === quadrant.id ? "ring-2 ring-stone-900" : ""}`}
            >
              <header className="flex items-baseline justify-between gap-2 px-3 py-2">
                <div>
                  <h2 className="text-sm font-semibold text-stone-900">{quadrant.title}</h2>
                  <p className="text-xs text-stone-500">
                    {quadrant.urgentLabel} · {quadrant.importantLabel}
                  </p>
                </div>
                <span className="text-xs text-stone-500">{items.length}</span>
              </header>
              <div className="min-h-0 flex-1 space-y-1 overflow-auto px-2 pb-2">
                {items.map((task) => (
                  <TaskCard key={task.id} task={task} canEdit={canEdit} onDragStart={dragStart} wide />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function TaskCard({
  task,
  canEdit,
  onDragStart,
  wide = false,
}: {
  task: TaskRecord;
  canEdit: boolean;
  onDragStart: (event: React.DragEvent, id: string) => void;
  wide?: boolean;
}) {
  return (
    <div
      draggable={canEdit}
      onDragStart={(event) => onDragStart(event, task.id)}
      className={`flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2 py-1 text-sm shadow-sm ${canEdit ? "cursor-grab active:cursor-grabbing" : ""} ${wide ? "" : "max-w-64"}`}
    >
      <StatusDot status={task.status} color={task.statusColor} />
      <Link href={`/tasks/${task.id}`} draggable={false} className="min-w-0 truncate hover:underline">
        {task.name}
      </Link>
    </div>
  );
}

function byName(a: TaskRecord, b: TaskRecord) {
  return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "ru");
}
