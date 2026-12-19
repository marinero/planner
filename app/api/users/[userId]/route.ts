import { currentAccount, rejectUnlessEditor } from "@/lib/access";
import { canBlockUser } from "@/lib/roles";
import { getUsers, renameUser, setUserBlocked } from "@/lib/queries";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request, context: { params: Promise<{ userId: string }> }) {
  const denied = await rejectUnlessEditor();
  if (denied) return denied;
  const { userId } = await context.params;
  if (!UUID.test(userId)) return Response.json({ error: "Пользователь" }, { status: 404 });
  const body = (await request.json()) as { name?: string; blocked?: boolean };
  if (typeof body.blocked === "boolean") {
    const account = await currentAccount();
    const users = await getUsers();
    const target = users.find((user) => user.id === userId);
    if (!target) return Response.json({ error: "Пользователь" }, { status: 404 });
    if (body.blocked && !canBlockUser(account, target)) {
      return Response.json({ error: "Этого пользователя нельзя заблокировать" }, { status: 400 });
    }
    const user = await setUserBlocked(userId, body.blocked);
    if (!user) return Response.json({ error: "Пользователь" }, { status: 404 });
    return Response.json(user);
  }
  const name = body.name?.trim() ?? "";
  if (!name || name.length > 200) return Response.json({ error: "Имя" }, { status: 400 });
  const user = await renameUser(userId, name);
  if (!user) return Response.json({ error: "Пользователь" }, { status: 404 });
  return Response.json(user);
}
