import { rejectUnlessEditor } from "@/lib/access";
import { createProject } from "@/lib/queries";

export async function POST(request: Request, context: { params: Promise<{ spaceId: string }> }) {
  const denied = await rejectUnlessEditor();
  if (denied) return denied;
  const { spaceId } = await context.params;
  const body = (await request.json()) as { name?: string };
  const name = body.name?.trim() ?? "";
  if (!name || name.length > 200) return Response.json({ error: "Название" }, { status: 400 });
  const project = await createProject(spaceId, name);
  if (!project) return Response.json({ error: "Нет пространства" }, { status: 404 });
  return Response.json(project);
}
