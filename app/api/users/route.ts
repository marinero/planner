import { rejectUnlessEditor } from "@/lib/access";
import { getManagedUsers, getTeams } from "@/lib/queries";

export async function GET() {
  const denied = await rejectUnlessEditor();
  if (denied) return denied;
  const [users, teams] = await Promise.all([getManagedUsers(), getTeams()]);
  return Response.json({ users, teams });
}
