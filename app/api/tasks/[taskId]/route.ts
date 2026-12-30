import { revalidatePath } from "next/cache";
import { rejectUnlessTask } from "@/lib/access";
import { getTask, saveDescription, setTaskKind, updateTask } from "@/lib/queries";
import { PLAN_STATUSES } from "@/lib/status";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const dynamic = "force-dynamic";

function refreshTaskViews(taskId: string, projectId: string) {
  revalidatePath(`/tasks/${taskId}`);
  revalidatePath(`/projects/${projectId}`);
}

export async function GET(_request: Request, context: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await context.params;
  if (!UUID.test(taskId)) return Response.json({ error: "Задача" }, { status: 400 });
  const denied = await rejectUnlessTask(taskId, "view");
  if (denied) return denied;
  const task = await getTask(taskId);
  if (!task) return Response.json({ error: "Задача" }, { status: 404 });
  return Response.json(task, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request, context: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await context.params;
  const denied = await rejectUnlessTask(taskId, "manage");
  if (denied) return denied;
  const body = (await request.json()) as {
    markdownDescription?: string;
    name?: string;
    status?: string;
    startDate?: string | null;
    endDate?: string | null;
    urgent?: boolean | null;
    important?: boolean | null;
    kind?: string;
  };

  if (typeof body.markdownDescription === "string") {
    const text = body.markdownDescription
      .replace(/\[(.*?)\]\([^)]*\)/g, "$1")
      .replace(/[#|*_`>\-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    await saveDescription(taskId, body.markdownDescription, text);
    const saved = await getTask(taskId);
    if (saved) refreshTaskViews(taskId, saved.projectId);
    return Response.json({ ok: true });
  }

  const patch: {
    name?: string;
    status?: string;
    startDate?: string | null;
    endDate?: string | null;
    urgent?: boolean | null;
    important?: boolean | null;
  } = {};
  if (typeof body.name === "string") {
    const name = body.name.trim();
    if (!name || name.length > 300) return Response.json({ error: "Название" }, { status: 400 });
    patch.name = name;
  }
  if (typeof body.status === "string") {
    const status = body.status.trim().toLowerCase();
    if (!PLAN_STATUSES.includes(status as (typeof PLAN_STATUSES)[number])) return Response.json({ error: "Статус" }, { status: 400 });
    patch.status = status;
  }
  if ("startDate" in body) {
    if (body.startDate != null && !ISO.test(body.startDate)) return Response.json({ error: "Дата" }, { status: 400 });
    patch.startDate = body.startDate;
  }
  if ("endDate" in body) {
    if (body.endDate != null && !ISO.test(body.endDate)) return Response.json({ error: "Дата" }, { status: 400 });
    patch.endDate = body.endDate;
  }
  if (body.kind === "task" || body.kind === "milestone") {
    const saved = await setTaskKind(taskId, body.kind);
    if (!saved) return Response.json({ error: "Задача" }, { status: 404 });
    if (Object.keys(body).every((key) => key === "kind")) {
      const task = await getTask(taskId);
      if (task) refreshTaskViews(taskId, task.projectId);
      return Response.json({ ok: true });
    }
  }
  if ("urgent" in body) {
    if (body.urgent !== null && typeof body.urgent !== "boolean") return Response.json({ error: "Срочность" }, { status: 400 });
    patch.urgent = body.urgent;
  }
  if ("important" in body) {
    if (body.important !== null && typeof body.important !== "boolean") return Response.json({ error: "Важность" }, { status: 400 });
    patch.important = body.important;
  }
  const saved = await updateTask(taskId, patch);
  if (!saved) return Response.json({ error: "Задача" }, { status: 404 });
  const task = await getTask(taskId);
  if (task) refreshTaskViews(taskId, task.projectId);
  return Response.json({ ok: true });
}
