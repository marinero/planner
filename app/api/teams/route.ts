import { rejectUnlessEditor } from "@/lib/access";
import { createTeam } from "@/lib/queries";

export async function POST(request: Request) {
  const denied = await rejectUnlessEditor();
  if (denied) return denied;
  const body = (await request.json()) as { name?: string };
  const name = body.name?.trim() ?? "";
  if (!name || name.length > 200) return Response.json({ error: "Название" }, { status: 400 });
  const team = await createTeam(name);
  return Response.json(team);
}
