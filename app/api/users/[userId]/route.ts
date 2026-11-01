import { rejectUnlessEditor } from "@/lib/access";
import { renameUser } from "@/lib/queries";

export async function PATCH(request: Request, context: { params: Promise<{ userId: string }> }) {
  const denied = await rejectUnlessEditor();
  if (denied) return denied;
  const { userId } = await context.params;
  const body = (await request.json()) as { name?: string };
  const name = body.name?.trim() ?? "";
  if (!name || name.length > 200) return Response.json({ error: "Имя" }, { status: 400 });
  const user = await renameUser(userId, name);
  if (!user) return Response.json({ error: "Пользователь" }, { status: 404 });
  return Response.json(user);
}
