import { currentAccount } from "@/lib/access";
import { createSpace } from "@/lib/queries";

export async function POST(request: Request) {
  const account = await currentAccount();
  if (!account) return Response.json({ error: "Нужен вход" }, { status: 401 });
  const body = (await request.json()) as { name?: string };
  const name = body.name?.trim() ?? "";
  if (!name || name.length > 200) return Response.json({ error: "Название" }, { status: 400 });
  const space = await createSpace(account.id, name);
  return Response.json(space);
}
