import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const OWNER_ID = "a0000000-0000-4000-8000-000000000001";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RAW_DIR = path.join(ROOT, "data", "clickup", "raw");
const FILE_DIR = path.join(ROOT, "data", "clickup", "files");

loadEnv(path.join(ROOT, ".env.local"));

const token = process.env.CLICKUP_API_TOKEN?.trim();
const databaseUrl = process.env.DATABASE_URL;
if (!token) {
  console.error("В .env.local нет CLICKUP_API_TOKEN. Добавьте персональный токен ClickUp и запустите npm run import:clickup ещё раз.");
  process.exit(1);
}
if (!databaseUrl) {
  console.error("В .env.local нет DATABASE_URL.");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: databaseUrl });
const stats = {
  spaces: 0,
  projectsFromFolders: 0,
  projectsFromLists: 0,
  aggregators: 0,
  tasks: 0,
  subtasks: 0,
  milestones: 0,
  archivedTasks: 0,
  withDescription: 0,
  emptyDescription: 0,
  missingDates: 0,
  missingParents: 0,
  refetchedDescriptions: 0,
  dependencies: 0,
  attachmentFiles: 0,
  attachmentFailures: 0,
};

const taskIds = new Map();
const pendingParents = [];
const dependencyLinks = [];

try {
  fs.mkdirSync(RAW_DIR, { recursive: true });
  fs.mkdirSync(FILE_DIR, { recursive: true });
  await ensureSchema();
  const teams = (await clickup("/team")).teams ?? [];
  console.log(`Рабочих пространств ClickUp: ${teams.length}`);
  for (const team of teams) {
    console.log(`Команда ${team.name}`);
    const milestoneIds = await milestoneTypeIds(team.id);
    const spaces = await collectSpaces(team.id);
    for (const space of spaces) {
      await importSpace(space, milestoneIds);
    }
  }
  await linkParents();
  await linkDependencies();
  const imported = stats.tasks + stats.aggregators;
  if (imported > 0) {
    await pool.query("DELETE FROM projects WHERE clickup_id IS NULL");
    await pool.query("DELETE FROM spaces WHERE clickup_id IS NULL");
  }
  const report = await buildReport();
  fs.writeFileSync(path.join(ROOT, "data", "clickup", "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await pool.end();
}

async function ensureSchema() {
  await pool.query(`
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;
    CREATE UNIQUE INDEX IF NOT EXISTS spaces_clickup_idx ON spaces (clickup_id);
    CREATE UNIQUE INDEX IF NOT EXISTS projects_clickup_idx ON projects (clickup_id);
    CREATE UNIQUE INDEX IF NOT EXISTS tasks_clickup_idx ON tasks (clickup_id);
  `);
}

async function milestoneTypeIds(teamId) {
  try {
    const data = await clickup(`/team/${teamId}/custom_item`);
    const items = data.custom_items ?? data.items ?? [];
    return new Set(
      items.filter((item) => /milestone|вех/i.test(item.name ?? "")).map((item) => String(item.id)),
    );
  } catch {
    return new Set();
  }
}

async function collectSpaces(teamId) {
  const active = (await clickup(`/team/${teamId}/space?archived=false`)).spaces ?? [];
  const archived = (await clickup(`/team/${teamId}/space?archived=true`)).spaces ?? [];
  const byId = new Map();
  for (const space of [...active, ...archived]) byId.set(space.id, space);
  return [...byId.values()];
}

async function importSpace(space, milestoneIds) {
  stats.spaces += 1;
  console.log(`Пространство ${space.name}`);
  const spaceId = await upsertSpace(space);
  const folders = await collectFolders(space.id);
  const folderListIds = new Set();
  for (const [index, folder] of folders.entries()) {
    const projectId = await upsertProject(spaceId, `folder:${folder.id}`, folder.name, index);
    stats.projectsFromFolders += 1;
    const lists = folder.lists?.length ? folder.lists : await collectLists(folder.id);
    for (const [listIndex, list] of lists.entries()) {
      folderListIds.add(list.id);
      await importListAsAggregator(projectId, list, listIndex, milestoneIds);
    }
  }
  const looseLists = (await collectSpaceLists(space.id)).filter((list) => !folderListIds.has(list.id));
  for (const [index, list] of looseLists.entries()) {
    const projectId = await upsertProject(spaceId, `list:${list.id}`, list.name, folders.length + index);
    stats.projectsFromLists += 1;
    await importListTasks(projectId, null, list, milestoneIds);
  }
}

async function importListAsAggregator(projectId, list, sortOrder, milestoneIds) {
  const detail = await clickup(`/list/${list.id}`).catch(() => list);
  const aggregatorId = await upsertTask({
    clickupId: `list:${list.id}`,
    projectId,
    parentId: null,
    kind: "task",
    name: detail.name ?? list.name,
    markdown: detail.content ?? "",
    text: plain(detail.content ?? ""),
    start: msToDate(detail.start_date),
    end: msToDate(detail.due_date),
    status: null,
    statusColor: null,
    priority: null,
    tags: [],
    assignees: [],
    customFields: {},
    checklists: [],
    attachments: [],
    sortOrder,
    archived: false,
  });
  stats.aggregators += 1;
  taskIds.set(`list:${list.id}`, aggregatorId);
  await importListTasks(projectId, aggregatorId, detail.id ? detail : list, milestoneIds);
}

async function importListTasks(projectId, aggregatorId, list, milestoneIds) {
  const tasks = await tasksForList(list.id);
  fs.writeFileSync(path.join(RAW_DIR, `list-${list.id}.json`), JSON.stringify(tasks));
  console.log(`  ${list.name}: ${tasks.length} задач`);
  const ordered = [...tasks].sort((a, b) => Number(a.orderindex ?? 0) - Number(b.orderindex ?? 0));
  for (const [index, task] of ordered.entries()) {
    if ((task.text_content || "").length > 80 && (task.markdown_description || "").length < (task.text_content || "").length * 0.6) {
      try {
        const full = await clickup(`/task/${task.id}?include_markdown_description=true`);
        Object.assign(task, full);
        stats.refetchedDescriptions += 1;
      } catch (error) {
        console.warn(`  не удалось дочитать ${task.id}: ${error.message}`);
      }
    }
    const markdown = task.markdown_description || "";
    if ((!task.attachments || task.attachments.length === 0) && markdown.includes("clickup-attachments.com")) {
      try {
        const full = await clickup(`/task/${task.id}`);
        task.attachments = full.attachments ?? [];
      } catch (error) {
        console.warn(`  не удалось дочитать вложения ${task.id}: ${error.message}`);
      }
    }
    const text = task.text_content || plain(markdown);
    if (markdown.trim() || text.trim()) stats.withDescription += 1;
    else stats.emptyDescription += 1;
    const start = msToDate(task.start_date);
    const end = msToDate(task.due_date);
    const kind = milestoneIds.has(String(task.custom_item_id ?? "")) ? "milestone" : "task";
    if (kind === "milestone") stats.milestones += 1;
    if (task.parent) stats.subtasks += 1;
    else stats.tasks += 1;
    if (task.archived) stats.archivedTasks += 1;
    if (!start || !end) stats.missingDates += 1;
    const files = await saveAttachments(task);
    const id = await upsertTask({
      clickupId: `task:${task.id}`,
      projectId,
      parentId: aggregatorId,
      kind,
      name: task.name ?? "Без названия",
      markdown,
      text,
      start: kind === "milestone" ? end ?? start : start,
      end: kind === "milestone" ? end ?? start : end,
      status: task.status?.status ?? null,
      statusColor: task.status?.color ?? null,
      priority: task.priority?.priority ?? null,
      tags: (task.tags ?? []).map((tag) => tag.name).filter(Boolean),
      assignees: (task.assignees ?? []).map((person) => ({ name: person.username || person.email || "Без имени" })),
      customFields: customFields(task.custom_fields ?? []),
      checklists: (task.checklists ?? []).map((list) => ({
        name: list.name ?? "Чеклист",
        items: (list.items ?? []).map((item) => ({ name: item.name ?? "", resolved: Boolean(item.resolved) })),
      })),
      attachments: files,
      sortOrder: index,
      archived: Boolean(task.archived),
    });
    taskIds.set(`task:${task.id}`, id);
    if (task.parent) pendingParents.push({ id, parentKey: `task:${task.parent}` });
    for (const link of task.dependencies ?? []) {
      if (link.depends_on && link.task_id) {
        dependencyLinks.push({ predecessor: `task:${link.depends_on}`, successor: `task:${link.task_id}` });
      }
    }
  }
}

async function linkParents() {
  for (const row of pendingParents) {
    const parentId = taskIds.get(row.parentKey);
    if (!parentId) {
      stats.missingParents += 1;
      continue;
    }
    await pool.query("UPDATE tasks SET parent_id = $2 WHERE id = $1", [row.id, parentId]);
  }
}

async function linkDependencies() {
  const seen = new Set();
  for (const link of dependencyLinks) {
    const predecessor = taskIds.get(link.predecessor);
    const successor = taskIds.get(link.successor);
    const key = `${link.predecessor}->${link.successor}`;
    if (!predecessor || !successor || predecessor === successor || seen.has(key)) continue;
    seen.add(key);
    await pool.query(
      `INSERT INTO dependencies (project_id, predecessor_id, successor_id)
       SELECT project_id, $1, $2 FROM tasks WHERE id = $2
       ON CONFLICT (predecessor_id, successor_id) DO NOTHING`,
      [predecessor, successor],
    );
    stats.dependencies += 1;
  }
}

async function upsertSpace(space) {
  const result = await pool.query(
    `INSERT INTO spaces (owner_id, name, color, sort_order, clickup_id)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (clickup_id) DO UPDATE SET name = EXCLUDED.name, color = EXCLUDED.color
     RETURNING id`,
    [OWNER_ID, space.name, space.color ?? null, Number(space.orderindex ?? 0), `space:${space.id}`],
  );
  return result.rows[0].id;
}

async function upsertProject(spaceId, clickupId, name, sortOrder) {
  const result = await pool.query(
    `INSERT INTO projects (space_id, name, sort_order, clickup_id)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (clickup_id) DO UPDATE SET name = EXCLUDED.name, space_id = EXCLUDED.space_id, sort_order = EXCLUDED.sort_order
     RETURNING id`,
    [spaceId, name, sortOrder, clickupId],
  );
  const id = result.rows[0].id;
  await pool.query(
    `INSERT INTO view_columns (project_id, view, columns)
     VALUES ($1, 'gantt', ARRAY['name','start','end']), ($1, 'list', ARRAY['name','start','end','status'])
     ON CONFLICT (project_id, view) DO NOTHING`,
    [id],
  );
  return id;
}

async function upsertTask(task) {
  const result = await pool.query(
    `INSERT INTO tasks (
       project_id, parent_id, kind, name, markdown_description, text_content,
       start_date, end_date, status, status_color, priority, tags, assignees,
       custom_fields, checklists, attachments, sort_order, archived, clickup_id
     ) VALUES (
       $1, $2, $3, $4, $5, $6,
       $7::date, $8::date, $9, $10, $11, $12::jsonb, $13::jsonb,
       $14::jsonb, $15::jsonb, $16::jsonb, $17, $18, $19
     )
     ON CONFLICT (clickup_id) DO UPDATE SET
       project_id = EXCLUDED.project_id,
       parent_id = COALESCE(tasks.parent_id, EXCLUDED.parent_id),
       kind = EXCLUDED.kind,
       name = EXCLUDED.name,
       markdown_description = EXCLUDED.markdown_description,
       text_content = EXCLUDED.text_content,
       start_date = EXCLUDED.start_date,
       end_date = EXCLUDED.end_date,
       status = EXCLUDED.status,
       status_color = EXCLUDED.status_color,
       priority = EXCLUDED.priority,
       tags = EXCLUDED.tags,
       assignees = EXCLUDED.assignees,
       custom_fields = EXCLUDED.custom_fields,
       checklists = EXCLUDED.checklists,
       attachments = EXCLUDED.attachments,
       sort_order = EXCLUDED.sort_order,
       archived = EXCLUDED.archived,
       updated_at = now()
     RETURNING id`,
    [
      task.projectId,
      task.parentId,
      task.kind,
      task.name,
      task.markdown,
      task.text,
      task.start,
      task.end,
      task.status,
      task.statusColor,
      task.priority,
      JSON.stringify(task.tags),
      JSON.stringify(task.assignees),
      JSON.stringify(task.customFields),
      JSON.stringify(task.checklists),
      JSON.stringify(task.attachments),
      task.sortOrder,
      task.archived,
      task.clickupId,
    ],
  );
  return result.rows[0].id;
}

async function saveAttachments(task) {
  const saved = [];
  for (const file of task.attachments ?? []) {
    const name = file.title || file.name || file.id || "file";
    const safe = name.replace(/[^\p{L}\p{N}._ -]+/gu, "_").slice(0, 120);
    const target = path.join(FILE_DIR, `${task.id}-${file.id ?? saved.length}-${safe}`);
    try {
      if (!fs.existsSync(target) && file.url) {
        let response = await fetch(file.url);
        if (!response.ok) {
          response = await fetch(file.url, { headers: { Authorization: token } });
        }
        if (!response.ok) throw new Error(String(response.status));
        const bytes = Buffer.from(await response.arrayBuffer());
        if (bytes.length > 25 * 1024 * 1024) throw new Error("файл больше 25 МБ");
        fs.writeFileSync(target, bytes);
      }
      stats.attachmentFiles += 1;
    } catch (error) {
      stats.attachmentFailures += 1;
      console.warn(`  вложение ${name}: ${error.message}`);
    }
    saved.push({ name, path: file.url || null });
  }
  return saved;
}

function customFields(fields) {
  const out = {};
  for (const field of fields) {
    const value = fieldValue(field);
    if (value) out[field.name || field.id] = value;
  }
  return out;
}

function fieldValue(field) {
  const value = field.value;
  if (value == null || value === "") return "";
  if (field.type === "drop_down") {
    const option = (field.type_config?.options ?? []).find((item) => item.id === value || item.orderindex === value);
    return option?.name ?? String(value);
  }
  if (field.type === "labels" && Array.isArray(value)) {
    const options = field.type_config?.options ?? [];
    return value.map((id) => options.find((item) => item.id === id)?.label ?? options.find((item) => item.id === id)?.name ?? id).join(", ");
  }
  if (typeof value === "string" || typeof value === "number") return String(value);
  return JSON.stringify(value);
}

async function collectFolders(spaceId) {
  const active = (await clickup(`/space/${spaceId}/folder?archived=false`)).folders ?? [];
  const archived = (await clickup(`/space/${spaceId}/folder?archived=true`)).folders ?? [];
  const byId = new Map();
  for (const folder of [...active, ...archived]) byId.set(folder.id, folder);
  return [...byId.values()].sort((a, b) => Number(a.orderindex ?? 0) - Number(b.orderindex ?? 0));
}

async function collectLists(folderId) {
  const active = (await clickup(`/folder/${folderId}/list?archived=false`)).lists ?? [];
  const archived = (await clickup(`/folder/${folderId}/list?archived=true`)).lists ?? [];
  const byId = new Map();
  for (const list of [...active, ...archived]) byId.set(list.id, list);
  return [...byId.values()].sort((a, b) => Number(a.orderindex ?? 0) - Number(b.orderindex ?? 0));
}

async function collectSpaceLists(spaceId) {
  const active = (await clickup(`/space/${spaceId}/list?archived=false`)).lists ?? [];
  const archived = (await clickup(`/space/${spaceId}/list?archived=true`)).lists ?? [];
  const byId = new Map();
  for (const list of [...active, ...archived]) byId.set(list.id, list);
  return [...byId.values()].sort((a, b) => Number(a.orderindex ?? 0) - Number(b.orderindex ?? 0));
}

async function tasksForList(listId) {
  const byId = new Map();
  for (const archived of [false, true]) {
    for (let page = 0; page < 300; page += 1) {
      const data = await clickup(
        `/list/${listId}/task?page=${page}&subtasks=true&include_closed=true&include_markdown_description=true&archived=${archived}`,
      );
      const batch = data.tasks ?? [];
      for (const task of batch) byId.set(task.id, task);
      if (batch.length < 100 || data.last_page === true) break;
    }
  }
  return [...byId.values()];
}

async function buildReport() {
  const counts = await pool.query(`
    SELECT
      (SELECT count(*) FROM spaces WHERE clickup_id IS NOT NULL) AS spaces,
      (SELECT count(*) FROM projects WHERE clickup_id IS NOT NULL) AS projects,
      (SELECT count(*) FROM tasks WHERE clickup_id LIKE 'list:%') AS aggregators,
      (SELECT count(*) FROM tasks WHERE clickup_id LIKE 'task:%') AS tasks,
      (SELECT count(*) FROM tasks WHERE clickup_id LIKE 'task:%' AND parent_id IS NOT NULL) AS nested,
      (SELECT count(*) FROM tasks WHERE markdown_description LIKE '%|%') AS descriptions_with_tables
  `);
  const spain = await pool.query(`
    SELECT name, length(markdown_description) AS markdown_length, markdown_description LIKE '%|%' AS has_table
    FROM tasks WHERE name ILIKE '%spain%'
    ORDER BY length(markdown_description) DESC
    LIMIT 8
  `);
  const emoji = await pool.query(`
    SELECT name FROM tasks
    WHERE name ~ '[^[:ascii:]]'
    ORDER BY name
    LIMIT 8
  `);
  return { stats, database: counts.rows[0], spain: spain.rows, emojiSamples: emoji.rows.map((row) => row.name) };
}

async function clickup(pathname) {
  const url = `https://api.clickup.com/api/v2${pathname}`;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const response = await fetch(url, { headers: { Authorization: token } });
    if (response.status === 429) {
      const wait = Number(response.headers.get("retry-after") || 2) * 1000;
      await sleep(wait);
      continue;
    }
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`${response.status} ${pathname} ${body.slice(0, 180)}`);
    }
    await sleep(120);
    return response.json();
  }
  throw new Error(`лимит ClickUp: ${pathname}`);
}

function msToDate(value) {
  if (value == null || value === "" || value === "0") return null;
  const date = new Date(Number(value));
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function plain(markdown) {
  return markdown.replace(/\[(.*?)\]\([^)]*\)/g, "$1").replace(/[#|*_`>\-]/g, " ").replace(/\s+/g, " ").trim();
}

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match || process.env[match[1]]) continue;
    process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
