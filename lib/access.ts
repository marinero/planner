import { pool } from "@/lib/db";
import { currentPlannerUser } from "@/lib/current-user";
import { canEditPlans } from "@/lib/roles";
import { ensureSpaceMembers } from "@/lib/schema";

export { canEditPlans, PLAN_EDITOR_EMAIL } from "@/lib/roles";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PlannerAccount = {
  id: string;
  email: string;
  name: string;
  admin: boolean;
};

export type AccessLevel = "none" | "view" | "manage";

export function isPlannerAdmin(session: { email?: string | null } | null | undefined) {
  return canEditPlans(session?.email);
}

export async function currentAccount(): Promise<PlannerAccount | null> {
  const session = await currentPlannerUser();
  if (!session || session.blocked) return null;
  return {
    id: session.id,
    email: session.email,
    name: session.name,
    admin: isPlannerAdmin(session),
  };
}

export async function rejectUnlessEditor(): Promise<Response | null> {
  const account = await currentAccount();
  if (account?.admin) return null;
  return Response.json({ error: "Только просмотр" }, { status: 403 });
}

function deny(level: AccessLevel, need: "view" | "manage"): Response | null {
  if (level === "none") return Response.json({ error: "Нет доступа" }, { status: 404 });
  if (need === "manage" && level !== "manage") return Response.json({ error: "Только просмотр" }, { status: 403 });
  return null;
}

export async function spaceAccess(spaceId: string, account: PlannerAccount): Promise<AccessLevel> {
  await ensureSpaceMembers();
  const result = await pool.query<{ owner_id: string; member: boolean }>(
    `SELECT s.owner_id,
            EXISTS (SELECT 1 FROM space_members m WHERE m.space_id = s.id AND m.user_id = $2) AS member
     FROM spaces s
     WHERE s.id = $1`,
    [spaceId, account.id],
  );
  const row = result.rows[0];
  if (!row) return "none";
  if (account.admin || row.owner_id === account.id) return "manage";
  if (row.member) return "view";
  return "none";
}

export async function spaceContentAccess(spaceId: string, account: PlannerAccount): Promise<AccessLevel> {
  const level = await spaceAccess(spaceId, account);
  if (level === "view") return "manage";
  return level;
}

export async function projectAccess(projectId: string, account: PlannerAccount): Promise<AccessLevel> {
  const result = await pool.query<{ space_id: string }>("SELECT space_id FROM projects WHERE id = $1", [projectId]);
  const spaceId = result.rows[0]?.space_id;
  if (!spaceId) return "none";
  return spaceContentAccess(spaceId, account);
}

export async function taskAccess(taskId: string, account: PlannerAccount): Promise<AccessLevel> {
  const result = await pool.query<{ space_id: string }>(
    `SELECT p.space_id
     FROM tasks t
     JOIN projects p ON p.id = t.project_id
     WHERE t.id = $1`,
    [taskId],
  );
  const spaceId = result.rows[0]?.space_id;
  if (!spaceId) return "none";
  return spaceContentAccess(spaceId, account);
}

export function rejectUnlessSpaceContent(spaceId: string) {
  return rejectUnlessAccess(spaceId, (account) => spaceContentAccess(spaceId, account), "manage");
}

async function rejectUnlessAccess(id: string, lookup: (account: PlannerAccount) => Promise<AccessLevel>, need: "view" | "manage") {
  if (!UUID.test(id)) return Response.json({ error: "Нет доступа" }, { status: 404 });
  const account = await currentAccount();
  if (!account) {
    if (need === "view") return null;
    return Response.json({ error: "Только просмотр" }, { status: 403 });
  }
  return deny(await lookup(account), need);
}

export function rejectUnlessSpace(spaceId: string, need: "view" | "manage") {
  return rejectUnlessAccess(spaceId, (account) => spaceAccess(spaceId, account), need);
}

export function rejectUnlessProject(projectId: string, need: "view" | "manage") {
  return rejectUnlessAccess(projectId, (account) => projectAccess(projectId, account), need);
}

export function rejectUnlessTask(taskId: string, need: "view" | "manage") {
  return rejectUnlessAccess(taskId, (account) => taskAccess(taskId, account), need);
}
