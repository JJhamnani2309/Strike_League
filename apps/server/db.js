import { drizzle } from "drizzle-orm/node-postgres";
import { pgTable, uuid, text, jsonb, timestamp } from "drizzle-orm/pg-core";
import { desc, sql } from "drizzle-orm";
const history = pgTable("matches", {
  id: uuid().primaryKey(),
  mode: text().notNull(),
  ranking: jsonb().notNull(),
  finished: timestamp().defaultNow(),
});
const db = process.env.DATABASE_URL ? drizzle(process.env.DATABASE_URL) : null;
if (process.argv.includes("--migrate")) {
  if (!db) throw Error("Set DATABASE_URL");
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS matches (id uuid primary key, mode text not null, ranking jsonb not null, finished timestamp default now())`,
  );
  await db.$client.end();
}
const recent = [];
export async function save(row) {
  if (db) return db.insert(history).values(row).onConflictDoNothing();
  recent.unshift(row);
  recent.length = Math.min(20, recent.length);
}
export async function results() {
  return db
    ? db.select().from(history).orderBy(desc(history.finished)).limit(20)
    : recent;
}
