import { currentPlannerUser } from "@/lib/current-user";

export const PLAN_EDITOR_EMAIL = "monia.ru@gmail.com";

export function canEditPlans(email: string | null | undefined) {
  return (email ?? "").trim().toLowerCase() === PLAN_EDITOR_EMAIL;
}

export async function rejectUnlessEditor(): Promise<Response | null> {
  const session = await currentPlannerUser();
  if (canEditPlans(session?.email)) return null;
  return Response.json({ error: "Только просмотр" }, { status: 403 });
}
