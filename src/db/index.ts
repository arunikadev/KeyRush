import { Pool } from "pg";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { attachDatabasePool } from "@vercel/functions";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";
import { shouldAutoEndEvent } from "@/lib/visibility";

type KeyRushDb = NodePgDatabase<typeof schema>;

declare global {
  // eslint-disable-next-line no-var
  var __keyrushPgPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __keyrushDb: KeyRushDb | undefined;
}

export function getPool(): Pool {
  if (globalThis.__keyrushPgPool) {
    return globalThis.__keyrushPgPool;
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Run `npx neon@latest deploy` to pull Neon env vars."
    );
  }
  const pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 15_000,
    connectionTimeoutMillis: 10_000,
  });
  try {
    attachDatabasePool(pool);
  } catch {
    // Safe no-op outside Vercel runtime
  }
  globalThis.__keyrushPgPool = pool;
  return pool;
}

export function getDb(): KeyRushDb {
  if (!globalThis.__keyrushDb) {
    globalThis.__keyrushDb = drizzle(getPool(), { schema });
  }
  return globalThis.__keyrushDb;
}

export const db: KeyRushDb = new Proxy({} as KeyRushDb, {
  get(_target, prop, receiver) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export async function getOrCreateCurrentEvent(
  now: Date = new Date()
): Promise<schema.EventRow> {
  const database = getDb();
  const existing = await database
    .select()
    .from(schema.events)
    .where(eq(schema.events.isCurrent, true))
    .orderBy(desc(schema.events.createdAt))
    .limit(1);

  let current = existing[0];

  if (!current) {
    const inserted = await database
      .insert(schema.events)
      .values({
        isCurrent: true,
        title: "KeyRush Live Arena",
        status: "LOBBY",
        eventDurationSec: 600,
        testDurationSec: 30,
        language: "id",
        textMode: "WORDS",
        sameSeedForAll: true,
        wordSeed: Math.floor(1000 + Math.random() * 90000),
        minAccuracy: 80,
        leaderboardMode: "VISIBLE",
        autoHideEnabled: true,
        autoHideMinutes: 2,
        autoHideTargetMode: "FROZEN",
      })
      .returning();
    current = inserted[0];
  }

  if (shouldAutoEndEvent(current, now)) {
    const updated = await database
      .update(schema.events)
      .set({
        status: "ENDED",
        updatedAt: now,
      })
      .where(eq(schema.events.id, current.id))
      .returning();
    if (updated[0]) {
      current = updated[0];
    }
  }

  return current;
}
