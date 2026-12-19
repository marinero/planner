import { pool } from "@/lib/db";

let ready: Promise<void> | null = null;
let flagsReady: Promise<void> | null = null;
let blockedReady: Promise<void> | null = null;

export function ensureSpaceMembers() {
  if (!ready) {
    ready = pool
      .query(
        `CREATE TABLE IF NOT EXISTS space_members (
           space_id uuid NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
           user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
           created_at timestamptz NOT NULL DEFAULT now(),
           PRIMARY KEY (space_id, user_id)
         )`,
      )
      .then(() => undefined)
      .catch((error: unknown) => {
        ready = null;
        throw error;
      });
  }
  return ready;
}

export function ensureUserBlocked() {
  if (!blockedReady) {
    blockedReady = pool
      .query("ALTER TABLE users ADD COLUMN IF NOT EXISTS blocked boolean NOT NULL DEFAULT false")
      .then(() => undefined)
      .catch((error: unknown) => {
        blockedReady = null;
        throw error;
      });
  }
  return blockedReady;
}

export function ensureTaskFlags() {
  if (!flagsReady) {
    flagsReady = pool
      .query("ALTER TABLE tasks ADD COLUMN IF NOT EXISTS urgent boolean")
      .then(() => pool.query("ALTER TABLE tasks ADD COLUMN IF NOT EXISTS important boolean"))
      .then(() => undefined)
      .catch((error: unknown) => {
        flagsReady = null;
        throw error;
      });
  }
  return flagsReady;
}
