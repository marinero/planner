import { rejectUnlessProject } from "@/lib/access";
import { pool } from "@/lib/db";
import { saveSchedule } from "@/lib/queries";
import type { ScheduleUpdate } from "@/lib/types";

export async function POST(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await context.params;
  const denied = await rejectUnlessProject(projectId, "manage");
  if (denied) return denied;
  const body = (await request.json()) as { updates?: ScheduleUpdate[] };
  const updates = body.updates ?? [];
  if (updates.length === 0) return Response.json({ ok: true });

  const ids = updates.map((update) => update.id);
  const owned = await pool.query<{ id: string }>("SELECT id FROM tasks WHERE project_id = $1 AND id = ANY($2::uuid[])", [
    projectId,
    ids,
  ]);
  if (owned.rows.length !== ids.length) {
    return Response.json({ error: "Задача не из этого проекта" }, { status: 400 });
  }

  const iso = /^\d{4}-\d{2}-\d{2}$/;
  for (const update of updates) {
    if (update.startDate && !iso.test(update.startDate)) return Response.json({ error: "Дата" }, { status: 400 });
    if (update.endDate && !iso.test(update.endDate)) return Response.json({ error: "Дата" }, { status: 400 });
  }

  await saveSchedule(updates);
  return Response.json({ ok: true });
}
