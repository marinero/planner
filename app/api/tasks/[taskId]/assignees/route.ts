import { rejectUnlessTask } from "@/lib/access";
import { addTaskAssignee, removeTaskAssignee } from "@/lib/queries";

export async function POST(request: Request, context: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await context.params;
  const denied = await rejectUnlessTask(taskId, "manage");
  if (denied) return denied;
  const body = (await request.json()) as { kind?: string; id?: string };
  if ((body.kind !== "user" && body.kind !== "team") || !body.id) {
    return Response.json({ error: "Исполнитель" }, { status: 400 });
  }
  const link = await addTaskAssignee(taskId, body.kind, body.id);
  if (!link) return Response.json({ error: "Исполнитель" }, { status: 404 });
  return Response.json(link);
}

export async function DELETE(request: Request, context: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await context.params;
  const denied = await rejectUnlessTask(taskId, "manage");
  if (denied) return denied;
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind");
  const id = url.searchParams.get("id");
  if ((kind !== "user" && kind !== "team") || !id) return Response.json({ error: "Исполнитель" }, { status: 400 });
  await removeTaskAssignee(taskId, kind, id);
  return Response.json({ ok: true });
}
