import { rejectUnlessEditor } from "@/lib/access";
import { createSpace } from "@/lib/queries";

export async function POST(request: Request) {
  const denied = await rejectUnlessEditor();
  if (denied) return denied;
  const body = (await request.json()) as { name?: string };
  const name = body.name?.trim() ?? "";
  if (!name || name.length > 200) return Response.json({ error: "Название" }, { status: 400 });
  const space = await createSpace(name);
  return Response.json(space);
}
