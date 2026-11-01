import { rejectUnlessEditor } from "@/lib/access";
import { deleteTeam } from "@/lib/queries";

export async function DELETE(_request: Request, context: { params: Promise<{ teamId: string }> }) {
  const denied = await rejectUnlessEditor();
  if (denied) return denied;
  const { teamId } = await context.params;
  const removed = await deleteTeam(teamId);
  if (!removed) return Response.json({ error: "Команда" }, { status: 404 });
  return Response.json({ ok: true });
}
