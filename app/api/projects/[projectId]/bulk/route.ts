import { rejectUnlessProject } from "@/lib/access";
import { deleteTasks, moveTasks, placeTasks, setTasksAssignee, setTasksKind, setTasksStatus } from "@/lib/queries";
import { PLAN_STATUSES } from "@/lib/status";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function idsOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && UUID.test(item)).slice(0, 500);
}

function uuidOrNull(value: unknown): string | null {
  return typeof value === "string" && UUID.test(value) ? value : null;
}

export async function POST(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await context.params;
  const denied = await rejectUnlessProject(projectId, "manage");
  if (denied) return denied;
  if (!UUID.test(projectId)) return Response.json({ error: "Проект" }, { status: 400 });
  const body = (await request.json()) as {
    action?: string;
    ids?: unknown;
    status?: string;
    assignee?: { kind?: string; id?: string } | null;
    parentId?: string | null;
    beforeId?: string | null;
    targetProjectId?: string;
    kind?: string;
  };
  const ids = idsOf(body.ids);
  if (ids.length === 0) return Response.json({ error: "Задачи" }, { status: 400 });

  if (body.action === "status") {
    const status = body.status ?? "";
    if (!(PLAN_STATUSES as readonly string[]).includes(status)) return Response.json({ error: "Статус" }, { status: 400 });
    const updated = await setTasksStatus(projectId, ids, status);
    return Response.json({ ids: updated });
  }

  if (body.action === "assignee") {
    const raw = body.assignee;
    let assignee: { kind: "user" | "team"; id: string } | null | undefined;
    if (raw == null) assignee = null;
    else if ((raw.kind === "user" || raw.kind === "team") && typeof raw.id === "string" && UUID.test(raw.id)) {
      assignee = { kind: raw.kind, id: raw.id };
    }
    if (assignee === undefined) return Response.json({ error: "Исполнитель" }, { status: 400 });
    try {
      const result = await setTasksAssignee(projectId, ids, assignee);
      return Response.json(result);
    } catch {
      return Response.json({ error: "Исполнитель" }, { status: 400 });
    }
  }

  if (body.action === "kind") {
    const kind = body.kind === "milestone" ? "milestone" : body.kind === "task" ? "task" : null;
    if (!kind) return Response.json({ error: "Тип" }, { status: 400 });
    const updated = await setTasksKind(projectId, ids, kind);
    return Response.json({ ids: updated });
  }

  if (body.action === "delete") {
    await deleteTasks(projectId, ids);
    return Response.json({ ok: true });
  }

  if (body.action === "place") {
    const parentId = body.parentId == null || body.parentId === "" ? null : uuidOrNull(body.parentId);
    const beforeId = body.beforeId == null || body.beforeId === "" ? null : uuidOrNull(body.beforeId);
    if (body.parentId && !parentId) return Response.json({ error: "Родитель" }, { status: 400 });
    if (body.beforeId && !beforeId) return Response.json({ error: "Позиция" }, { status: 400 });
    const ok = await placeTasks(projectId, ids, parentId, beforeId);
    if (!ok) return Response.json({ error: "Не удалось переместить" }, { status: 400 });
    return Response.json({ ok: true });
  }

  if (body.action === "move") {
    const targetProjectId = uuidOrNull(body.targetProjectId);
    const parentId = body.parentId == null || body.parentId === "" ? null : uuidOrNull(body.parentId);
    if (!targetProjectId) return Response.json({ error: "Проект" }, { status: 400 });
    const targetDenied = await rejectUnlessProject(targetProjectId, "manage");
    if (targetDenied) return targetDenied;
    if (body.parentId && !parentId) return Response.json({ error: "Родитель" }, { status: 400 });
    const ok = await moveTasks(projectId, ids, targetProjectId, parentId);
    if (!ok) return Response.json({ error: "Не удалось переместить" }, { status: 400 });
    return Response.json({ ok: true });
  }

  return Response.json({ error: "Действие" }, { status: 400 });
}
