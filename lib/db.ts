import { Pool } from "pg";

const globalForPg = globalThis as unknown as { plannerPool?: Pool };

export const pool =
  globalForPg.plannerPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
  });

if (process.env.NODE_ENV !== "production") globalForPg.plannerPool = pool;
