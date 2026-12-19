import { rejectUnlessEditor } from "@/lib/access";
import { removeSpaceMember } from "@/lib/queries";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function DELETE(_request: Request, context: { params: Promise<{ spaceId: string; userId: string }> }) {
  const denied = await rejectUnlessEditor();
  if (denied) return denied;
  const { spaceId, userId } = await context.params;
  if (!UUID.test(spaceId) || !UUID.test(userId)) return Response.json({ error: "Нет пользователя" }, { status: 404 });
  const removed = await removeSpaceMember(spaceId, userId);
  if (!removed) return Response.json({ error: "Нет пространства" }, { status: 404 });
  return Response.json({ ok: true });
}
