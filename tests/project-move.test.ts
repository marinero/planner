import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pool } from "@/lib/db";
import {
  convertProjectToGroupTask,
  createProject,
  createTask,
  findOrCreateUser,
  getProject,
  getTasks,
  moveProjectToSpace,
} from "@/lib/queries";

const stamp = Date.now();
const ownerEmail = `move-owner-${stamp}@planner.test`;

let ownerId = "";
let spaceA = "";
let spaceB = "";
let projectA = "";
let projectB = "";
let projectC = "";

async function dbReady() {
  if (!process.env.DATABASE_URL) return false;
  try {
    await pool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}

describe("project move", () => {
  let ready = false;

  beforeAll(async () => {
    ready = await dbReady();
    if (!ready) throw new Error("Planner database is not available");

    const owner = await findOrCreateUser("Move Owner", ownerEmail);
    ownerId = owner.id;
    const createdSpaceA = await pool.query<{ id: string }>(
      "INSERT INTO spaces (owner_id, name, sort_order) VALUES ($1, $2, 9998) RETURNING id",
      [ownerId, `Move A ${stamp}`],
    );
    const createdSpaceB = await pool.query<{ id: string }>(
      "INSERT INTO spaces (owner_id, name, sort_order) VALUES ($1, $2, 9999) RETURNING id",
      [ownerId, `Move B ${stamp}`],
    );
    spaceA = createdSpaceA.rows[0].id;
    spaceB = createdSpaceB.rows[0].id;
    const createdA = await createProject(spaceA, `Travel ${stamp}`);
    const createdB = await createProject(spaceA, `Archive ${stamp}`);
    const createdC = await createProject(spaceB, `Other ${stamp}`);
    if (!createdA || !createdB || !createdC) throw new Error("projects");
    projectA = createdA.id;
    projectB = createdB.id;
    projectC = createdC.id;
  });

  afterAll(async () => {
    if (!ready) return;
    if (spaceA) await pool.query("DELETE FROM spaces WHERE id = $1", [spaceA]);
    if (spaceB) await pool.query("DELETE FROM spaces WHERE id = $1", [spaceB]);
    await pool.query("DELETE FROM users WHERE email = $1", [ownerEmail]);
  });

  it("moves a project into another space", async () => {
    expect(await moveProjectToSpace(projectC, spaceA)).toBe(true);
    const moved = await getProject(projectC);
    expect(moved?.spaceId).toBe(spaceA);
    expect(await moveProjectToSpace(projectC, spaceB)).toBe(true);
    expect((await getProject(projectC))?.spaceId).toBe(spaceB);
  });

  it("converts a project into a group task under another project", async () => {
    const root = await createTask({ projectId: projectA, parentId: null, kind: "task", name: "Israel" });
    const child = await createTask({ projectId: projectA, parentId: root!.id, kind: "task", name: "Hotel" });
    const archiveRoot = await createTask({ projectId: projectB, parentId: null, kind: "task", name: "Old trips" });
    expect(root && child && archiveRoot).toBeTruthy();

    const converted = await convertProjectToGroupTask(projectA, projectB, archiveRoot!.id);
    expect(converted?.taskId).toBeTruthy();
    expect(await getProject(projectA)).toBeNull();

    const tasks = await getTasks(projectB);
    const group = tasks.find((task) => task.id === converted!.taskId);
    expect(group?.name).toBe(`Travel ${stamp}`);
    expect(group?.parentId).toBe(archiveRoot!.id);
    expect(tasks.find((task) => task.id === root!.id)?.parentId).toBe(group!.id);
    expect(tasks.find((task) => task.id === child!.id)?.parentId).toBe(root!.id);
    expect(tasks.find((task) => task.id === child!.id)?.projectId).toBe(projectB);
  });
});
