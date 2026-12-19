import { cookies } from "next/headers";
import { PLANNER_COOKIE, readPlannerSession, type PlannerSession } from "@/lib/planner-session";
import { findOrCreateUser } from "@/lib/queries";

export async function currentPlannerUser(): Promise<(PlannerSession & { id: string; blocked: boolean }) | null> {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "";
  const token = (await cookies()).get(PLANNER_COOKIE)?.value;
  const session = await readPlannerSession(token, secret);
  if (!session) return null;
  const user = await findOrCreateUser(session.name, session.email);
  return { ...session, id: user.id, name: user.name, blocked: user.blocked };
}
