import { rejectUnlessEditor } from "@/lib/access";
import { saveDescription, updateTask } from "@/lib/queries";
import { PLAN_STATUSES } from "@/lib/status";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export async function PATCH(request: Request, context: { params: Promise<{ taskId: string }> }) {
  const denied = await rejectUnlessEditor();
  if (denied) return denied;
  const { taskId } = await context.params;
  const body = (await request.json()) as {
    markdownDescription?: string;
    name?: string;
    status?: string;
    startDate?: string | null;
    endDate?: string | null;
  };

  if (typeof body.markdownDescription === "string") {
    const text = body.markdownDescription
      .replace(/\[(.*?)\]\([^)]*\)/g, "$1")
      .replace(/[#|*_`>\-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    await saveDescription(taskId, body.markdownDescription, text);
    return Response.json({ ok: true });
  }

  const patch: { name?: string; status?: string; startDate?: string | null; endDate?: string | null } = {};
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
  const saved = await updateTask(taskId, patch);
  if (!saved) return Response.json({ error: "Задача" }, { status: 404 });
  return Response.json({ ok: true });
}
