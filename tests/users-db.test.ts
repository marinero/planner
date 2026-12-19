import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pool } from "@/lib/db";
import {
  addSpaceMember,
  addTeamMember,
  createTeam,
  findOrCreateUser,
  getManagedUsers,
  getUsers,
  removeSpaceMember,
  removeTeamMember,
  setUserBlocked,
  userIsBlocked,
} from "@/lib/queries";
import { userRoleLabel } from "@/lib/roles";

const stamp = Date.now();
const ownerEmail = `owner-${stamp}@planner.test`;
const memberEmail = `member-${stamp}@planner.test`;
const twinEmail = `twin-${stamp}@planner.test`;

let ownerId = "";
let memberId = "";
let twinId = "";
let spaceId = "";
let teamId = "";

async function dbReady() {
  if (!process.env.DATABASE_URL) return false;
  try {
    await pool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}

describe("user management data", () => {
  let ready = false;

  beforeAll(async () => {
    ready = await dbReady();
    if (!ready) throw new Error("Planner database is not available");

    const owner = await findOrCreateUser("Stanislav Manchinskii", ownerEmail);
    const member = await findOrCreateUser("Stanislav Manchinskii", memberEmail);
    const twin = await findOrCreateUser("Stanislav Manchinskii", twinEmail);
    ownerId = owner.id;
    memberId = member.id;
    twinId = twin.id;

    const space = await pool.query<{ id: string }>(
      "INSERT INTO spaces (owner_id, name, sort_order) VALUES ($1, $2, 9999) RETURNING id",
      [ownerId, `UM test ${stamp}`],
    );
    spaceId = space.rows[0].id;
    expect(await addSpaceMember(spaceId, memberId)).toBe("ok");

    const team = await createTeam(`UM team ${stamp}`);
    teamId = team.id;
    expect(await addTeamMember(teamId, memberId)).toBe(true);
  });

  afterAll(async () => {
    if (!ready) {
      await pool.end();
      return;
    }
    if (teamId) await pool.query("DELETE FROM teams WHERE id = $1", [teamId]);
    if (spaceId) await pool.query("DELETE FROM spaces WHERE id = $1", [spaceId]);
    await pool.query("DELETE FROM users WHERE email = ANY($1::text[])", [[ownerEmail, memberEmail, twinEmail]]);
    await pool.end();
  });

  it("returns email and role fields used to tell identical names apart", async () => {
    const users = await getUsers();
    const twins = users.filter((user) => user.name === "Stanislav Manchinskii" && user.email.endsWith("@planner.test"));
    expect(twins).toHaveLength(3);
    expect(new Set(twins.map((user) => user.email)).size).toBe(3);
    for (const user of twins) {
      expect(user.email).toContain("@");
      expect(userRoleLabel(user.email)).toBe("Пользователь");
      expect(user.admin).toBe(false);
      expect(user.blocked).toBe(false);
    }
  });

  it("shows spaces and teams for a managed user", async () => {
    const users = await getManagedUsers();
    const owner = users.find((user) => user.id === ownerId);
    const member = users.find((user) => user.id === memberId);
    expect(owner?.spaces).toEqual([{ id: spaceId, name: `UM test ${stamp}`, role: "owner" }]);
    expect(member?.spaces).toEqual([{ id: spaceId, name: `UM test ${stamp}`, role: "member" }]);
    expect(member?.teams).toEqual([{ id: teamId, name: `UM team ${stamp}` }]);
  });

  it("removes a user from a space and a team", async () => {
    expect(await removeSpaceMember(spaceId, memberId)).toBe(true);
    await removeTeamMember(teamId, memberId);
    const users = await getManagedUsers();
    const member = users.find((user) => user.id === memberId);
    expect(member?.spaces).toEqual([]);
    expect(member?.teams).toEqual([]);
  });

  it("blocks and unblocks a user", async () => {
    const blocked = await setUserBlocked(twinId, true);
    expect(blocked?.blocked).toBe(true);
    expect(await userIsBlocked(twinEmail)).toBe(true);
    const listed = (await getUsers()).find((user) => user.id === twinId);
    expect(listed?.blocked).toBe(true);

    const opened = await setUserBlocked(twinId, false);
    expect(opened?.blocked).toBe(false);
    expect(await userIsBlocked(twinEmail)).toBe(false);
  });
});
