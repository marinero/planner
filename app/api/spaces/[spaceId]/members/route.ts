import { rejectUnlessEditor } from "@/lib/access";
import { addSpaceMember, getSpaceMembership } from "@/lib/queries";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, context: { params: Promise<{ spaceId: string }> }) {
  const denied = await rejectUnlessEditor();
  if (denied) return denied;
  const { spaceId } = await context.params;
  if (!UUID.test(spaceId)) return Response.json({ error: "Нет пространства" }, { status: 404 });
  const membership = await getSpaceMembership(spaceId);
  if (!membership) return Response.json({ error: "Нет пространства" }, { status: 404 });
  return Response.json(membership);
}

export async function POST(request: Request, context: { params: Promise<{ spaceId: string }> }) {
  const denied = await rejectUnlessEditor();
  if (denied) return denied;
  const { spaceId } = await context.params;
  if (!UUID.test(spaceId)) return Response.json({ error: "Нет пространства" }, { status: 404 });
  const body = (await request.json()) as { userId?: string };
  const userId = body.userId ?? "";
  if (!UUID.test(userId)) return Response.json({ error: "Пользователь" }, { status: 400 });
  const result = await addSpaceMember(spaceId, userId);
  if (result === "missing") return Response.json({ error: "Нет пользователя" }, { status: 404 });
  if (result === "owner") return Response.json({ error: "Владелец уже видит пространство" }, { status: 400 });
  return Response.json({ ok: true });
}
