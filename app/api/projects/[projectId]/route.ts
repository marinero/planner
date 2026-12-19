import { rejectUnlessProject } from "@/lib/access";
import { deleteProject, renameProject } from "@/lib/queries";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await context.params;
  const denied = await rejectUnlessProject(projectId, "manage");
  if (denied) return denied;
  if (!UUID.test(projectId)) return Response.json({ error: "Проект" }, { status: 400 });
  const body = (await request.json()) as { name?: string };
  const name = body.name?.trim() ?? "";
  if (!name || name.length > 200) return Response.json({ error: "Название" }, { status: 400 });
  const updated = await renameProject(projectId, name);
  if (!updated) return Response.json({ error: "Нет проекта" }, { status: 404 });
  return Response.json({ id: projectId, name });
}

export async function DELETE(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await context.params;
  const denied = await rejectUnlessProject(projectId, "manage");
  if (denied) return denied;
  if (!UUID.test(projectId)) return Response.json({ error: "Проект" }, { status: 400 });
  const removed = await deleteProject(projectId);
  if (!removed) return Response.json({ error: "Нет проекта" }, { status: 404 });
  return Response.json({ ok: true });
}
