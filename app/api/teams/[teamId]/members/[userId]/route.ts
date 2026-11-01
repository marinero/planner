import { rejectUnlessEditor } from "@/lib/access";
import { removeTeamMember } from "@/lib/queries";

export async function DELETE(_request: Request, context: { params: Promise<{ teamId: string; userId: string }> }) {
  const denied = await rejectUnlessEditor();
  if (denied) return denied;
  const { teamId, userId } = await context.params;
  await removeTeamMember(teamId, userId);
  return Response.json({ ok: true });
}
