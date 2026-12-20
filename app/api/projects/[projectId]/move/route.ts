import { rejectUnlessProject, rejectUnlessSpaceContent } from "@/lib/access";
import { convertProjectToGroupTask, getProject, moveProjectToSpace } from "@/lib/queries";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuidOrNull(value: unknown): string | null {
  return typeof value === "string" && UUID.test(value) ? value : null;
}

export async function POST(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await context.params;
  const denied = await rejectUnlessProject(projectId, "manage");
  if (denied) return denied;
  if (!UUID.test(projectId)) return Response.json({ error: "Проект" }, { status: 400 });
  const project = await getProject(projectId);
  if (!project) return Response.json({ error: "Нет проекта" }, { status: 404 });

  const body = (await request.json()) as {
    spaceId?: unknown;
    targetProjectId?: unknown;
    parentId?: unknown;
  };

  const spaceId = uuidOrNull(body.spaceId);
  if (spaceId) {
    const spaceDenied = await rejectUnlessSpaceContent(spaceId);
    if (spaceDenied) return spaceDenied;
    const ok = await moveProjectToSpace(projectId, spaceId);
    if (!ok) return Response.json({ error: "Не удалось переместить" }, { status: 400 });
    return Response.json({ ok: true, kind: "space", projectId, spaceId });
  }

  const targetProjectId = uuidOrNull(body.targetProjectId);
  if (!targetProjectId) return Response.json({ error: "Куда" }, { status: 400 });
  if (targetProjectId === projectId) return Response.json({ error: "Проект" }, { status: 400 });
  const targetDenied = await rejectUnlessProject(targetProjectId, "manage");
  if (targetDenied) return targetDenied;
  const parentId = body.parentId == null || body.parentId === "" ? null : uuidOrNull(body.parentId);
  if (body.parentId && !parentId) return Response.json({ error: "Родитель" }, { status: 400 });
  const converted = await convertProjectToGroupTask(projectId, targetProjectId, parentId);
  if (!converted) return Response.json({ error: "Не удалось переместить" }, { status: 400 });
  return Response.json({ ok: true, kind: "task", projectId: targetProjectId, taskId: converted.taskId });
}
