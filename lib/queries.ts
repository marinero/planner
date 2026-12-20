import { pool } from "./db";
import { canEditPlans } from "./roles";
import { ensureSpaceMembers, ensureTaskFlags, ensureUserBlocked } from "./schema";
import { collectDescendants } from "./placement";
import { statusPaint } from "./status";
import { isOpenTodoStatus, type TodoItem } from "./todo";
import type {
  Dependency,
  DirectoryUser,
  ManagedUser,
  NavSpace,
  NavTeam,
  ProjectRecord,
  ScheduleUpdate,
  TaskAssigneeLink,
  TaskRecord,
} from "./types";

type TaskRow = {
  id: string;
  project_id: string;
  parent_id: string | null;
  kind: "task" | "milestone";
  name: string;
  markdown_description: string;
  text_content: string;
  start_date: string | null;
  end_date: string | null;
  time_estimate_minutes: number | null;
  time_spent_minutes: number | null;
  status: string | null;
  status_color: string | null;
  priority: string | null;
  urgent: boolean | null;
  important: boolean | null;
  tags: string[] | null;
  assignees: { name: string }[] | null;
  custom_fields: Record<string, string> | null;
  checklists: { name: string; items: { name: string; resolved: boolean }[] }[] | null;
  attachments: { name: string; path: string | null }[] | null;
  sort_order: number;
};

function mapTask(row: TaskRow): TaskRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    parentId: row.parent_id,
    kind: row.kind,
    name: row.name,
    markdownDescription: row.markdown_description,
    textContent: row.text_content,
    startDate: row.start_date,
    endDate: row.end_date,
    timeEstimateMinutes: row.time_estimate_minutes,
    timeSpentMinutes: row.time_spent_minutes,
    status: row.status,
    statusColor: row.status_color,
    priority: row.priority,
    urgent: row.urgent,
    important: row.important,
    tags: row.tags ?? [],
    assignees: row.assignees ?? [],
    customFields: row.custom_fields ?? {},
    checklists: row.checklists ?? [],
    attachments: row.attachments ?? [],
    sortOrder: row.sort_order,
  };
}

const TASK_SELECT = `
  SELECT id, project_id, parent_id, kind, name, markdown_description, text_content,
         to_char(start_date, 'YYYY-MM-DD') AS start_date,
         to_char(end_date, 'YYYY-MM-DD') AS end_date,
         time_estimate_minutes, time_spent_minutes, status, status_color, priority,
         urgent, important, tags, assignees, custom_fields, checklists, attachments, sort_order
  FROM tasks
`;

export async function getNavigation(viewer?: { id: string; admin: boolean } | null): Promise<NavSpace[]> {
  await ensureSpaceMembers();
  const spaces = viewer
    ? await pool.query<{ id: string; name: string; owner_id: string; member: boolean }>(
        `SELECT id, name, owner_id,
                EXISTS (
                  SELECT 1 FROM space_members m WHERE m.space_id = spaces.id AND m.user_id = $1
                ) AS member
         FROM spaces
         WHERE $2::boolean OR owner_id = $1 OR EXISTS (
           SELECT 1 FROM space_members m WHERE m.space_id = spaces.id AND m.user_id = $1
         )
         ORDER BY sort_order, name`,
        [viewer.id, viewer.admin],
      )
    : await pool.query<{ id: string; name: string; owner_id: string; member: boolean }>(
        "SELECT id, name, owner_id, false AS member FROM spaces ORDER BY sort_order, name",
      );
  if (spaces.rows.length === 0) return [];
  const projects = await pool.query<{ id: string; space_id: string; name: string }>(
    "SELECT id, space_id, name FROM projects WHERE space_id = ANY($1::uuid[]) ORDER BY sort_order, name",
    [spaces.rows.map((space) => space.id)],
  );
  return spaces.rows.map((space) => {
    const canAdminister = Boolean(viewer && (viewer.admin || space.owner_id === viewer.id));
    return {
      id: space.id,
      name: space.name,
      canAdminister,
      canManage: canAdminister || Boolean(viewer && space.member),
      projects: projects.rows
        .filter((project) => project.space_id === space.id)
        .map((project) => ({ id: project.id, name: project.name })),
    };
  });
}

export async function getProject(id: string): Promise<ProjectRecord | null> {
  const result = await pool.query<{
    id: string;
    space_id: string;
    space_name: string;
    name: string;
    color: string | null;
  }>(
    `SELECT p.id, p.space_id, s.name AS space_name, p.name, p.color
     FROM projects p JOIN spaces s ON s.id = p.space_id
     WHERE p.id = $1`,
    [id],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    spaceId: row.space_id,
    spaceName: row.space_name,
    name: row.name,
    color: row.color,
  };
}

export async function getTodoItems(spaceIds: string[]): Promise<TodoItem[]> {
  if (spaceIds.length === 0) return [];
  await ensureTaskFlags();
  const result = await pool.query<
    TaskRow & {
      space_id: string;
      space_name: string;
      project_name: string;
    }
  >(
    `SELECT t.id, t.project_id, t.parent_id, t.kind, t.name, t.markdown_description, t.text_content,
            to_char(t.start_date, 'YYYY-MM-DD') AS start_date,
            to_char(t.end_date, 'YYYY-MM-DD') AS end_date,
            t.time_estimate_minutes, t.time_spent_minutes, t.status, t.status_color, t.priority,
            t.urgent, t.important, t.tags, t.assignees, t.custom_fields, t.checklists, t.attachments, t.sort_order,
            s.id AS space_id, s.name AS space_name, p.name AS project_name
     FROM tasks t
     JOIN projects p ON p.id = t.project_id
     JOIN spaces s ON s.id = p.space_id
     WHERE t.archived = false
       AND s.id = ANY($1::uuid[])
       AND NOT EXISTS (
         SELECT 1 FROM tasks c WHERE c.parent_id = t.id AND c.archived = false
       )
     ORDER BY t.start_date NULLS LAST, t.name`,
    [spaceIds],
  );
  const items = result.rows.filter((row) => isOpenTodoStatus(row.status)).map((row) => ({
    ...mapTask(row),
    spaceId: row.space_id,
    spaceName: row.space_name,
    projectName: row.project_name,
    assigneeUserIds: [] as string[],
    assigneeTeamIds: [] as string[],
  }));
  if (items.length === 0) return [];
  const links = await pool.query<{
    task_id: string;
    kind: "user" | "team";
    user_id: string | null;
    team_id: string | null;
    name: string | null;
  }>(
    `SELECT a.task_id, a.kind, a.user_id, a.team_id, COALESCE(u.name, tm.name) AS name
     FROM task_assignees a
     LEFT JOIN users u ON u.id = a.user_id
     LEFT JOIN teams tm ON tm.id = a.team_id
     WHERE a.task_id = ANY($1::uuid[])`,
    [items.map((item) => item.id)],
  );
  const byId = new Map(items.map((item) => [item.id, item]));
  const linkedNames = new Map<string, string[]>();
  for (const link of links.rows) {
    const item = byId.get(link.task_id);
    if (!item) continue;
    if (link.kind === "user" && link.user_id) item.assigneeUserIds.push(link.user_id);
    if (link.kind === "team" && link.team_id) item.assigneeTeamIds.push(link.team_id);
    if (!link.name) continue;
    const names = linkedNames.get(link.task_id) ?? [];
    names.push(link.name);
    linkedNames.set(link.task_id, names);
  }
  for (const item of items) {
    const names = linkedNames.get(item.id);
    if (names?.length) item.assignees = names.map((name) => ({ name }));
  }
  return items;
}

export async function getTasks(projectId: string): Promise<TaskRecord[]> {
  await ensureTaskFlags();
  const result = await pool.query<TaskRow>(
    `${TASK_SELECT} WHERE project_id = $1 AND archived = false ORDER BY sort_order, name`,
    [projectId],
  );
  return result.rows.map(mapTask);
}

export async function getDependencies(projectId: string): Promise<Dependency[]> {
  const result = await pool.query<Dependency>(
    `SELECT predecessor_id AS "predecessorId", successor_id AS "successorId"
     FROM dependencies WHERE project_id = $1`,
    [projectId],
  );
  return result.rows;
}

export async function getColumns(projectId: string): Promise<Record<"gantt" | "list", string[]>> {
  const result = await pool.query<{ view: "gantt" | "list"; columns: string[] }>(
    "SELECT view, columns FROM view_columns WHERE project_id = $1",
    [projectId],
  );
  const fallback = ["name", "start", "end"];
  return {
    gantt: result.rows.find((row) => row.view === "gantt")?.columns ?? fallback,
    list: result.rows.find((row) => row.view === "list")?.columns ?? fallback,
  };
}

export async function getTask(id: string): Promise<TaskRecord | null> {
  await ensureTaskFlags();
  const result = await pool.query<TaskRow>(`${TASK_SELECT} WHERE id = $1`, [id]);
  const row = result.rows[0];
  return row ? mapTask(row) : null;
}

export async function getChildTasks(parentId: string): Promise<TaskRecord[]> {
  await ensureTaskFlags();
  const result = await pool.query<TaskRow>(
    `${TASK_SELECT} WHERE parent_id = $1 AND archived = false ORDER BY sort_order, name`,
    [parentId],
  );
  return result.rows.map(mapTask);
}

export async function saveSchedule(updates: ScheduleUpdate[]): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const update of updates) {
      await client.query(
        `UPDATE tasks
         SET start_date = $2::date, end_date = $3::date, updated_at = now()
         WHERE id = $1`,
        [update.id, update.startDate, update.endDate],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function createTask(input: {
  projectId: string;
  parentId: string | null;
  kind: "task" | "milestone";
  name: string;
}): Promise<TaskRecord | null> {
  if (input.parentId) {
    const parent = await pool.query("SELECT id FROM tasks WHERE id = $1 AND project_id = $2 AND archived = false", [
      input.parentId,
      input.projectId,
    ]);
    if (!parent.rows[0]) return null;
  }
  const order = await pool.query<{ next: number }>(
    "SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM tasks WHERE project_id = $1 AND parent_id IS NOT DISTINCT FROM $2",
    [input.projectId, input.parentId],
  );
  const inserted = await pool.query<{ id: string }>(
    `INSERT INTO tasks (project_id, parent_id, kind, name, status, sort_order)
     VALUES ($1, $2, $3, $4, 'to do', $5)
     RETURNING id`,
    [input.projectId, input.parentId, input.kind, input.name, order.rows[0]?.next ?? 1],
  );
  return getTask(inserted.rows[0].id);
}

export async function saveColumns(projectId: string, view: "gantt" | "list", columns: string[]): Promise<void> {
  await pool.query(
    `INSERT INTO view_columns (project_id, view, columns)
     VALUES ($1, $2, $3)
     ON CONFLICT (project_id, view) DO UPDATE SET columns = EXCLUDED.columns`,
    [projectId, view, columns],
  );
}

export async function createSpace(ownerId: string, name: string): Promise<{ id: string; name: string }> {
  const order = await pool.query<{ next: number }>("SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM spaces");
  const result = await pool.query<{ id: string; name: string }>(
    `INSERT INTO spaces (owner_id, name, sort_order) VALUES ($1, $2, $3) RETURNING id, name`,
    [ownerId, name, order.rows[0]?.next ?? 1],
  );
  return result.rows[0];
}

export async function getSpaceMembership(spaceId: string): Promise<{ ownerId: string; memberIds: string[] } | null> {
  await ensureSpaceMembers();
  const space = await pool.query<{ owner_id: string }>("SELECT owner_id FROM spaces WHERE id = $1", [spaceId]);
  const ownerId = space.rows[0]?.owner_id;
  if (!ownerId) return null;
  const members = await pool.query<{ user_id: string }>(
    "SELECT user_id FROM space_members WHERE space_id = $1 AND user_id <> $2",
    [spaceId, ownerId],
  );
  return { ownerId, memberIds: members.rows.map((row) => row.user_id) };
}

export async function addSpaceMember(spaceId: string, userId: string): Promise<"ok" | "missing" | "owner"> {
  await ensureSpaceMembers();
  const space = await pool.query<{ owner_id: string }>("SELECT owner_id FROM spaces WHERE id = $1", [spaceId]);
  const ownerId = space.rows[0]?.owner_id;
  if (!ownerId) return "missing";
  if (ownerId === userId) return "owner";
  const user = await pool.query("SELECT id FROM users WHERE id = $1", [userId]);
  if (!user.rows[0]) return "missing";
  await pool.query(
    "INSERT INTO space_members (space_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [spaceId, userId],
  );
  return "ok";
}

export async function removeSpaceMember(spaceId: string, userId: string): Promise<boolean> {
  await ensureSpaceMembers();
  const space = await pool.query("SELECT id FROM spaces WHERE id = $1", [spaceId]);
  if (!space.rows[0]) return false;
  await pool.query("DELETE FROM space_members WHERE space_id = $1 AND user_id = $2", [spaceId, userId]);
  return true;
}

export async function renameSpace(id: string, name: string): Promise<boolean> {
  const result = await pool.query("UPDATE spaces SET name = $2 WHERE id = $1", [id, name]);
  return (result.rowCount ?? 0) > 0;
}

export async function deleteSpace(id: string): Promise<boolean> {
  const result = await pool.query("DELETE FROM spaces WHERE id = $1", [id]);
  return (result.rowCount ?? 0) > 0;
}

export async function renameProject(id: string, name: string): Promise<boolean> {
  const result = await pool.query("UPDATE projects SET name = $2 WHERE id = $1", [id, name]);
  return (result.rowCount ?? 0) > 0;
}

export async function deleteProject(id: string): Promise<boolean> {
  const result = await pool.query("DELETE FROM projects WHERE id = $1", [id]);
  return (result.rowCount ?? 0) > 0;
}

export async function moveProjectToSpace(projectId: string, spaceId: string): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const project = await client.query<{ space_id: string }>("SELECT space_id FROM projects WHERE id = $1", [projectId]);
    if (!project.rows[0]) throw new Error("project");
    if (project.rows[0].space_id === spaceId) {
      await client.query("COMMIT");
      return true;
    }
    const space = await client.query("SELECT id FROM spaces WHERE id = $1", [spaceId]);
    if (!space.rows[0]) throw new Error("space");
    const order = await client.query<{ next: number }>(
      "SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM projects WHERE space_id = $1",
      [spaceId],
    );
    await client.query("UPDATE projects SET space_id = $2, sort_order = $3 WHERE id = $1", [
      projectId,
      spaceId,
      order.rows[0]?.next ?? 1,
    ]);
    await client.query("COMMIT");
    return true;
  } catch {
    await client.query("ROLLBACK");
    return false;
  } finally {
    client.release();
  }
}

export async function convertProjectToGroupTask(
  projectId: string,
  targetProjectId: string,
  parentId: string | null,
): Promise<{ taskId: string } | null> {
  if (projectId === targetProjectId) return null;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const source = await client.query<{ name: string }>("SELECT name FROM projects WHERE id = $1", [projectId]);
    if (!source.rows[0]) throw new Error("source");
    const target = await client.query("SELECT id FROM projects WHERE id = $1", [targetProjectId]);
    if (!target.rows[0]) throw new Error("target");
    if (parentId) {
      const parent = await client.query("SELECT id FROM tasks WHERE id = $1 AND project_id = $2 AND archived = false", [
        parentId,
        targetProjectId,
      ]);
      if (!parent.rows[0]) throw new Error("parent");
    }
    const order = await client.query<{ next: number }>(
      "SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM tasks WHERE project_id = $1 AND parent_id IS NOT DISTINCT FROM $2",
      [targetProjectId, parentId],
    );
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO tasks (project_id, parent_id, kind, name, status, sort_order)
       VALUES ($1, $2, 'task', $3, 'to do', $4)
       RETURNING id`,
      [targetProjectId, parentId, source.rows[0].name, order.rows[0]?.next ?? 1],
    );
    const taskId = inserted.rows[0].id;
    await client.query(
      `UPDATE tasks
       SET project_id = $2,
           parent_id = CASE WHEN parent_id IS NULL THEN $3 ELSE parent_id END,
           updated_at = now()
       WHERE project_id = $1`,
      [projectId, targetProjectId, taskId],
    );
    await client.query("UPDATE dependencies SET project_id = $2 WHERE project_id = $1", [projectId, targetProjectId]);
    const removed = await client.query("DELETE FROM projects WHERE id = $1", [projectId]);
    if ((removed.rowCount ?? 0) === 0) throw new Error("delete");
    await client.query("COMMIT");
    return { taskId };
  } catch {
    await client.query("ROLLBACK");
    return null;
  } finally {
    client.release();
  }
}

export async function createProject(spaceId: string, name: string): Promise<{ id: string; name: string } | null> {
  const space = await pool.query("SELECT id FROM spaces WHERE id = $1", [spaceId]);
  if (!space.rows[0]) return null;
  const order = await pool.query<{ next: number }>("SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM projects WHERE space_id = $1", [spaceId]);
  const result = await pool.query<{ id: string; name: string }>(
    `INSERT INTO projects (space_id, name, sort_order) VALUES ($1, $2, $3) RETURNING id, name`,
    [spaceId, name, order.rows[0]?.next ?? 1],
  );
  const project = result.rows[0];
  await pool.query(
    `INSERT INTO view_columns (project_id, view, columns) VALUES
       ($1, 'gantt', $2),
       ($1, 'list', $3)`,
    [project.id, ["name", "start", "end"], ["name", "start", "end", "status"]],
  );
  return project;
}

export async function getTeams(): Promise<NavTeam[]> {
  const result = await pool.query<{
    id: string;
    name: string;
    user_id: string | null;
    user_name: string | null;
    email: string | null;
  }>(
    `SELECT t.id, t.name, u.id AS user_id, u.name AS user_name, u.email
     FROM teams t
     LEFT JOIN team_members m ON m.team_id = t.id
     LEFT JOIN users u ON u.id = m.user_id
     ORDER BY t.sort_order, t.name, u.name`,
  );
  const teams: NavTeam[] = [];
  for (const row of result.rows) {
    let team = teams.find((item) => item.id === row.id);
    if (!team) {
      team = { id: row.id, name: row.name, members: [] };
      teams.push(team);
    }
    if (row.user_id && row.user_name && row.email) {
      team.members.push({ id: row.user_id, name: row.user_name, email: row.email });
    }
  }
  return teams;
}

type UserRow = {
  id: string;
  name: string;
  email: string;
  from_google: boolean;
  blocked: boolean;
  created_at?: string;
};

function mapUser(row: UserRow): DirectoryUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    fromGoogle: row.from_google,
    blocked: row.blocked,
    admin: canEditPlans(row.email),
    createdAt: row.created_at,
  };
}

const USER_SELECT = `id, name, email, google_sub IS NOT NULL AS from_google, blocked, to_char(created_at, 'YYYY-MM-DD') AS created_at`;

export async function getUsers(): Promise<DirectoryUser[]> {
  await ensureUserBlocked();
  const result = await pool.query<UserRow>(`SELECT ${USER_SELECT} FROM users ORDER BY name, email`);
  return result.rows.map(mapUser);
}

export async function getManagedUsers(): Promise<ManagedUser[]> {
  await ensureSpaceMembers();
  const users = await getUsers();
  const spaces = await pool.query<{ user_id: string; id: string; name: string; role: "owner" | "member" }>(
    `SELECT s.owner_id AS user_id, s.id, s.name, 'owner'::text AS role
     FROM spaces s
     UNION ALL
     SELECT m.user_id, s.id, s.name, 'member'::text AS role
     FROM space_members m
     JOIN spaces s ON s.id = m.space_id
     WHERE m.user_id <> s.owner_id
     ORDER BY 3`,
  );
  const teams = await pool.query<{ user_id: string; id: string; name: string }>(
    `SELECT m.user_id, t.id, t.name
     FROM team_members m
     JOIN teams t ON t.id = m.team_id
     ORDER BY t.name`,
  );
  return users.map((user) => ({
    ...user,
    spaces: spaces.rows.filter((row) => row.user_id === user.id).map((row) => ({ id: row.id, name: row.name, role: row.role })),
    teams: teams.rows.filter((row) => row.user_id === user.id).map((row) => ({ id: row.id, name: row.name })),
  }));
}

export async function renameUser(id: string, name: string): Promise<DirectoryUser | null> {
  await ensureUserBlocked();
  const result = await pool.query<UserRow>(
    `UPDATE users SET name = $2 WHERE id = $1 RETURNING ${USER_SELECT}`,
    [id, name],
  );
  const row = result.rows[0];
  return row ? mapUser(row) : null;
}

export async function setUserBlocked(id: string, blocked: boolean): Promise<DirectoryUser | null> {
  await ensureUserBlocked();
  const result = await pool.query<UserRow>(
    `UPDATE users SET blocked = $2 WHERE id = $1 RETURNING ${USER_SELECT}`,
    [id, blocked],
  );
  const row = result.rows[0];
  return row ? mapUser(row) : null;
}

export async function userIsBlocked(email: string): Promise<boolean> {
  await ensureUserBlocked();
  const result = await pool.query<{ blocked: boolean }>("SELECT blocked FROM users WHERE lower(email) = lower($1)", [email]);
  return Boolean(result.rows[0]?.blocked);
}

export async function createTeam(name: string): Promise<{ id: string; name: string }> {
  const order = await pool.query<{ next: number }>("SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM teams");
  const result = await pool.query<{ id: string; name: string }>(
    "INSERT INTO teams (name, sort_order) VALUES ($1, $2) RETURNING id, name",
    [name, order.rows[0]?.next ?? 1],
  );
  return result.rows[0];
}

export async function deleteTeam(id: string): Promise<boolean> {
  const result = await pool.query("DELETE FROM teams WHERE id = $1", [id]);
  return (result.rowCount ?? 0) > 0;
}

export async function findOrCreateUser(name: string, email: string): Promise<DirectoryUser> {
  await ensureUserBlocked();
  const existing = await pool.query<UserRow>(
    `SELECT ${USER_SELECT} FROM users WHERE lower(email) = lower($1)`,
    [email],
  );
  if (existing.rows[0]) return mapUser(existing.rows[0]);
  const created = await pool.query<UserRow>(
    `INSERT INTO users (email, name) VALUES ($1, $2) RETURNING ${USER_SELECT}`,
    [email, name],
  );
  return mapUser(created.rows[0]);
}

export async function upsertGoogleUser(profile: { sub: string; email: string; name: string }): Promise<string> {
  const bySub = await pool.query<{ id: string }>("SELECT id FROM users WHERE google_sub = $1", [profile.sub]);
  if (bySub.rows[0]) {
    await pool.query("UPDATE users SET email = $2, name = $3 WHERE id = $1", [bySub.rows[0].id, profile.email, profile.name]);
    return bySub.rows[0].id;
  }
  const result = await pool.query<{ id: string }>(
    `INSERT INTO users (email, name, google_sub)
     VALUES ($1, $2, $3)
     ON CONFLICT (email) DO UPDATE SET google_sub = EXCLUDED.google_sub, name = EXCLUDED.name
     RETURNING id`,
    [profile.email, profile.name, profile.sub],
  );
  return result.rows[0].id;
}

export async function addTeamMember(teamId: string, userId: string): Promise<boolean> {
  const team = await pool.query("SELECT id FROM teams WHERE id = $1", [teamId]);
  const user = await pool.query("SELECT id FROM users WHERE id = $1", [userId]);
  if (!team.rows[0] || !user.rows[0]) return false;
  await pool.query(
    "INSERT INTO team_members (team_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [teamId, userId],
  );
  return true;
}

export async function removeTeamMember(teamId: string, userId: string): Promise<void> {
  await pool.query("DELETE FROM team_members WHERE team_id = $1 AND user_id = $2", [teamId, userId]);
}

export async function getTaskAssignees(taskId: string): Promise<TaskAssigneeLink[]> {
  const result = await pool.query<{ kind: "user" | "team"; id: string; name: string }>(
    `SELECT a.kind, COALESCE(u.id, t.id) AS id, COALESCE(u.name, t.name) AS name
     FROM task_assignees a
     LEFT JOIN users u ON u.id = a.user_id
     LEFT JOIN teams t ON t.id = a.team_id
     WHERE a.task_id = $1 AND COALESCE(u.id, t.id) IS NOT NULL
     ORDER BY a.kind DESC, 3`,
    [taskId],
  );
  return result.rows;
}

export async function addTaskAssignee(taskId: string, kind: "user" | "team", id: string): Promise<TaskAssigneeLink | null> {
  const task = await pool.query("SELECT id FROM tasks WHERE id = $1", [taskId]);
  if (!task.rows[0]) return null;
  if (kind === "user") {
    const user = await pool.query<{ id: string; name: string }>("SELECT id, name FROM users WHERE id = $1", [id]);
    if (!user.rows[0]) return null;
    await pool.query(
      `INSERT INTO task_assignees (task_id, kind, user_id) VALUES ($1, 'user', $2)
       ON CONFLICT (task_id, user_id) WHERE user_id IS NOT NULL DO NOTHING`,
      [taskId, id],
    );
    return { kind: "user", id: user.rows[0].id, name: user.rows[0].name };
  }
  const team = await pool.query<{ id: string; name: string }>("SELECT id, name FROM teams WHERE id = $1", [id]);
  if (!team.rows[0]) return null;
  await pool.query(
    `INSERT INTO task_assignees (task_id, kind, team_id) VALUES ($1, 'team', $2)
     ON CONFLICT (task_id, team_id) WHERE team_id IS NOT NULL DO NOTHING`,
    [taskId, id],
  );
  return { kind: "team", id: team.rows[0].id, name: team.rows[0].name };
}

export async function removeTaskAssignee(taskId: string, kind: "user" | "team", id: string): Promise<void> {
  if (kind === "user") {
    await pool.query("DELETE FROM task_assignees WHERE task_id = $1 AND user_id = $2", [taskId, id]);
    return;
  }
  await pool.query("DELETE FROM task_assignees WHERE task_id = $1 AND team_id = $2", [taskId, id]);
}

const KIND_DATES = `
  start_date = CASE
    WHEN $KIND = 'milestone' THEN COALESCE(end_date, start_date)
    ELSE COALESCE(start_date, end_date)
  END,
  end_date = CASE
    WHEN $KIND = 'milestone' THEN COALESCE(end_date, start_date)
    ELSE COALESCE(end_date, start_date)
  END
`;

export async function setTaskKind(id: string, kind: "task" | "milestone"): Promise<boolean> {
  const result = await pool.query(
    `UPDATE tasks SET kind = $2, ${KIND_DATES.replaceAll("$KIND", "$2")}, updated_at = now() WHERE id = $1`,
    [id, kind],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function setTasksKind(projectId: string, ids: string[], kind: "task" | "milestone"): Promise<string[]> {
  const result = await pool.query<{ id: string }>(
    `UPDATE tasks SET kind = $3, ${KIND_DATES.replaceAll("$KIND", "$3")}, updated_at = now()
     WHERE project_id = $1 AND archived = false AND id = ANY($2::uuid[])
     RETURNING id`,
    [projectId, ids, kind],
  );
  return result.rows.map((row) => row.id);
}

export async function updateTask(
  id: string,
  patch: {
    name?: string;
    status?: string;
    startDate?: string | null;
    endDate?: string | null;
    urgent?: boolean | null;
    important?: boolean | null;
  },
): Promise<boolean> {
  await ensureTaskFlags();
  const sets: string[] = [];
  const values: unknown[] = [id];
  if (patch.name != null) {
    values.push(patch.name);
    sets.push(`name = $${values.length}`);
  }
  if (patch.status != null) {
    const paint = statusPaint(patch.status);
    values.push(paint.status);
    sets.push(`status = $${values.length}`);
    values.push(paint.color);
    sets.push(`status_color = $${values.length}`);
  }
  if ("startDate" in patch) {
    values.push(patch.startDate);
    sets.push(`start_date = $${values.length}::date`);
  }
  if ("endDate" in patch) {
    values.push(patch.endDate);
    sets.push(`end_date = $${values.length}::date`);
  }
  if ("urgent" in patch) {
    values.push(patch.urgent);
    sets.push(`urgent = $${values.length}`);
  }
  if ("important" in patch) {
    values.push(patch.important);
    sets.push(`important = $${values.length}`);
  }
  if (sets.length === 0) return false;
  const result = await pool.query(`UPDATE tasks SET ${sets.join(", ")}, updated_at = now() WHERE id = $1`, values);
  return (result.rowCount ?? 0) > 0;
}

export async function listTaskOutline(projectId: string): Promise<{ id: string; parentId: string | null; name: string; sortOrder: number }[]> {
  const result = await pool.query<{ id: string; parent_id: string | null; name: string; sort_order: number }>(
    `SELECT id, parent_id, name, sort_order
     FROM tasks
     WHERE project_id = $1 AND archived = false
     ORDER BY sort_order, name`,
    [projectId],
  );
  return result.rows.map((row) => ({ id: row.id, parentId: row.parent_id, name: row.name, sortOrder: row.sort_order }));
}

export async function setTasksStatus(projectId: string, ids: string[], status: string): Promise<string[]> {
  const paint = statusPaint(status);
  const result = await pool.query<{ id: string }>(
    `WITH RECURSIVE tree AS (
       SELECT id FROM tasks WHERE project_id = $1 AND archived = false AND id = ANY($2::uuid[])
       UNION
       SELECT t.id FROM tasks t JOIN tree ON t.parent_id = tree.id WHERE t.project_id = $1 AND t.archived = false
     )
     UPDATE tasks SET status = $3, status_color = $4, updated_at = now()
     WHERE id IN (SELECT id FROM tree)
     RETURNING id`,
    [projectId, ids, paint.status, paint.color],
  );
  return result.rows.map((row) => row.id);
}

export async function setTasksAssignee(
  projectId: string,
  ids: string[],
  assignee: { kind: "user" | "team"; id: string } | null,
): Promise<{ ids: string[]; name: string | null }> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query<{ id: string }>(
      `SELECT id FROM tasks WHERE project_id = $1 AND archived = false AND id = ANY($2::uuid[])`,
      [projectId, ids],
    );
    const taskIds = found.rows.map((row) => row.id);
    if (taskIds.length === 0) throw new Error("empty");
    await client.query(`DELETE FROM task_assignees WHERE task_id = ANY($1::uuid[])`, [taskIds]);
    let name: string | null = null;
    if (assignee?.kind === "user") {
      const user = await client.query<{ name: string }>("SELECT name FROM users WHERE id = $1", [assignee.id]);
      if (!user.rows[0]) throw new Error("user");
      name = user.rows[0].name;
      await client.query(
        `INSERT INTO task_assignees (task_id, kind, user_id)
         SELECT t.id, 'user', $2 FROM unnest($1::uuid[]) AS t(id)`,
        [taskIds, assignee.id],
      );
    } else if (assignee?.kind === "team") {
      const team = await client.query<{ name: string }>("SELECT name FROM teams WHERE id = $1", [assignee.id]);
      if (!team.rows[0]) throw new Error("team");
      name = team.rows[0].name;
      await client.query(
        `INSERT INTO task_assignees (task_id, kind, team_id)
         SELECT t.id, 'team', $2 FROM unnest($1::uuid[]) AS t(id)`,
        [taskIds, assignee.id],
      );
    }
    await client.query(`UPDATE tasks SET assignees = $2::jsonb, updated_at = now() WHERE id = ANY($1::uuid[])`, [
      taskIds,
      JSON.stringify(name ? [{ name }] : []),
    ]);
    await client.query("COMMIT");
    return { ids: taskIds, name };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteTasks(projectId: string, ids: string[]): Promise<number> {
  const result = await pool.query(`DELETE FROM tasks WHERE project_id = $1 AND id = ANY($2::uuid[])`, [projectId, ids]);
  return result.rowCount ?? 0;
}

export async function placeTasks(projectId: string, ids: string[], parentId: string | null, beforeId: string | null): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const loaded = await client.query<{ id: string; parent_id: string | null; sort_order: number; name: string }>(
      `SELECT id, parent_id, sort_order, name FROM tasks WHERE project_id = $1 AND archived = false`,
      [projectId],
    );
    const rows = loaded.rows.map((row) => ({ id: row.id, parentId: row.parent_id, sortOrder: row.sort_order, name: row.name }));
    const byId = new Map(rows.map((row) => [row.id, row]));
    const roots = rootIds(rows, ids);
    if (roots.length === 0 || roots.some((id) => !byId.has(id))) throw new Error("missing");
    if (parentId && !byId.has(parentId)) throw new Error("parent");
    const descendants = collectDescendants(rows, roots);
    if (parentId && descendants.has(parentId)) throw new Error("cycle");
    if (beforeId && (!byId.has(beforeId) || descendants.has(beforeId) || byId.get(beforeId)?.parentId !== parentId)) {
      throw new Error("before");
    }
    for (const id of roots) {
      await client.query(`UPDATE tasks SET parent_id = $2, updated_at = now() WHERE id = $1`, [id, parentId]);
    }
    const moving = new Set(roots);
    const siblings = rows
      .filter((row) => row.parentId === parentId && !moving.has(row.id))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    const block = roots.map((id) => byId.get(id)!);
    const index = beforeId ? siblings.findIndex((row) => row.id === beforeId) : siblings.length;
    const at = index < 0 ? siblings.length : index;
    const ordered = [...siblings.slice(0, at), ...block, ...siblings.slice(at)];
    for (let position = 0; position < ordered.length; position += 1) {
      await client.query(`UPDATE tasks SET sort_order = $2 WHERE id = $1`, [ordered[position].id, position]);
    }
    await client.query("COMMIT");
    return true;
  } catch {
    await client.query("ROLLBACK");
    return false;
  } finally {
    client.release();
  }
}

export async function moveTasks(projectId: string, ids: string[], targetProjectId: string, parentId: string | null): Promise<boolean> {
  if (targetProjectId === projectId) return placeTasks(projectId, ids, parentId, null);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const target = await client.query(`SELECT id FROM projects WHERE id = $1`, [targetProjectId]);
    if (!target.rows[0]) throw new Error("project");
    const loaded = await client.query<{ id: string; parent_id: string | null; sort_order: number; name: string }>(
      `SELECT id, parent_id, sort_order, name FROM tasks WHERE project_id = $1 AND archived = false`,
      [projectId],
    );
    const rows = loaded.rows.map((row) => ({ id: row.id, parentId: row.parent_id, sortOrder: row.sort_order, name: row.name }));
    const roots = rootIds(rows, ids);
    if (roots.length === 0) throw new Error("missing");
    const moved = [...collectDescendants(rows, roots)];
    if (parentId) {
      const parent = await client.query<{ project_id: string }>(
        `SELECT project_id FROM tasks WHERE id = $1 AND archived = false`,
        [parentId],
      );
      if (!parent.rows[0] || parent.rows[0].project_id !== targetProjectId || moved.includes(parentId)) throw new Error("parent");
    }
    const order = await client.query<{ next: number }>(
      `SELECT COALESCE(MAX(sort_order), 0) AS next FROM tasks WHERE project_id = $1 AND parent_id IS NOT DISTINCT FROM $2`,
      [targetProjectId, parentId],
    );
    await client.query(`UPDATE tasks SET project_id = $2, updated_at = now() WHERE id = ANY($1::uuid[])`, [moved, targetProjectId]);
    let sort = (order.rows[0]?.next ?? 0) + 1;
    for (const id of roots) {
      await client.query(`UPDATE tasks SET parent_id = $2, sort_order = $3 WHERE id = $1`, [id, parentId, sort]);
      sort += 1;
    }
    await client.query(
      `DELETE FROM dependencies
       WHERE (predecessor_id = ANY($1::uuid[]) OR successor_id = ANY($1::uuid[]))
         AND NOT (predecessor_id = ANY($1::uuid[]) AND successor_id = ANY($1::uuid[]))`,
      [moved],
    );
    await client.query(`UPDATE dependencies SET project_id = $2 WHERE predecessor_id = ANY($1::uuid[])`, [moved, targetProjectId]);
    await client.query("COMMIT");
    return true;
  } catch {
    await client.query("ROLLBACK");
    return false;
  } finally {
    client.release();
  }
}

function rootIds(rows: { id: string; parentId: string | null }[], ids: string[]): string[] {
  const set = new Set(ids);
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.filter((id) => {
    if (!byId.has(id)) return false;
    let parent = byId.get(id)?.parentId ?? null;
    while (parent) {
      if (set.has(parent)) return false;
      parent = byId.get(parent)?.parentId ?? null;
    }
    return true;
  });
}

export async function saveDescription(id: string, markdown: string, text: string): Promise<void> {
  await pool.query(
    `UPDATE tasks
     SET markdown_description = $2, text_content = $3, updated_at = now()
     WHERE id = $1`,
    [id, markdown, text],
  );
}
