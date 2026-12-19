import { rejectUnlessSpace } from "@/lib/access";
import { deleteSpace, renameSpace } from "@/lib/queries";

export async function PATCH(request: Request, context: { params: Promise<{ spaceId: string }> }) {
  const { spaceId } = await context.params;
  const denied = await rejectUnlessSpace(spaceId, "manage");
  if (denied) return denied;
  const body = (await request.json()) as { name?: string };
  const name = body.name?.trim() ?? "";
  if (!name || name.length > 200) return Response.json({ error: "Название" }, { status: 400 });
  const updated = await renameSpace(spaceId, name);
  if (!updated) return Response.json({ error: "Нет пространства" }, { status: 404 });
  return Response.json({ id: spaceId, name });
}

export async function DELETE(_request: Request, context: { params: Promise<{ spaceId: string }> }) {
  const { spaceId } = await context.params;
  const denied = await rejectUnlessSpace(spaceId, "manage");
  if (denied) return denied;
  const removed = await deleteSpace(spaceId);
  if (!removed) return Response.json({ error: "Нет пространства" }, { status: 404 });
  return Response.json({ ok: true });
}
