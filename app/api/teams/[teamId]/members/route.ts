import { rejectUnlessEditor } from "@/lib/access";
import { addTeamMember, findOrCreateUser } from "@/lib/queries";

export async function POST(request: Request, context: { params: Promise<{ teamId: string }> }) {
  const denied = await rejectUnlessEditor();
  if (denied) return denied;
  const { teamId } = await context.params;
  const body = (await request.json()) as { userId?: string; name?: string; email?: string };
  if (body.userId) {
    const added = await addTeamMember(teamId, body.userId);
    if (!added) return Response.json({ error: "Пользователь" }, { status: 404 });
    return Response.json({ id: body.userId });
  }
  const name = body.name?.trim() ?? "";
  const email = body.email?.trim() ?? "";
  if (!name || name.length > 200 || !email.includes("@") || email.length > 200) {
    return Response.json({ error: "Имя и почта" }, { status: 400 });
  }
  const user = await findOrCreateUser(name, email);
  const added = await addTeamMember(teamId, user.id);
  if (!added) return Response.json({ error: "Команда" }, { status: 404 });
  return Response.json(user);
}
