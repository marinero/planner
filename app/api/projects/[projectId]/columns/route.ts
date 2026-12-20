import { rejectUnlessProject } from "@/lib/access";
import { saveColumns } from "@/lib/queries";

const ALLOWED = new Set(["name", "start", "end", "days", "workdays", "wdspent", "status", "priority", "urgent", "important", "tags", "assignees", "estimate"]);

export async function PUT(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await context.params;
  const denied = await rejectUnlessProject(projectId, "manage");
  if (denied) return denied;
  const body = (await request.json()) as { view?: string; columns?: string[] };
  if (body.view !== "gantt" && body.view !== "list") {
    return Response.json({ error: "Вид" }, { status: 400 });
  }
  const columns = (body.columns ?? []).filter((key) => ALLOWED.has(key) || key.startsWith("cf:"));
  const ordered = ["name", ...columns.filter((key) => key !== "name")];
  await saveColumns(projectId, body.view, ordered);
  return Response.json({ ok: true });
}
