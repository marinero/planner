import { revalidatePath } from "next/cache";
import { rejectUnlessProject } from "@/lib/access";
import { createTask, getTasks, listTaskOutline } from "@/lib/queries";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await context.params;
  if (!UUID.test(projectId)) return Response.json({ error: "Проект" }, { status: 400 });
  const denied = await rejectUnlessProject(projectId, "view");
  if (denied) return denied;
  const full = new URL(request.url).searchParams.get("full") === "1";
  return Response.json(full ? await getTasks(projectId) : await listTaskOutline(projectId), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await context.params;
  const denied = await rejectUnlessProject(projectId, "manage");
  if (denied) return denied;
  const body = (await request.json()) as { parentId?: string | null; kind?: string };
  const kind = body.kind === "milestone" ? "milestone" : body.kind === "task" ? "task" : null;
  if (!kind) return Response.json({ error: "Тип" }, { status: 400 });
  const parentId = body.parentId || null;
  const task = await createTask({
    projectId,
    parentId,
    kind,
    name: kind === "milestone" ? "Новая веха" : "Новая задача",
  });
  if (!task) return Response.json({ error: "Родитель" }, { status: 400 });
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/tasks/${task.id}`);
  return Response.json(task);
}
