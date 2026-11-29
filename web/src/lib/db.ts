import fs from "node:fs";
import path from "node:path";
import BetterSqlite3, { type Database } from "better-sqlite3";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS care_item (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  details TEXT,
  periods TEXT NOT NULL,
  follow_ups TEXT NOT NULL DEFAULT '[]',
  position INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS care_check (
  date TEXT NOT NULL,
  care_item_id INTEGER NOT NULL REFERENCES care_item(id) ON DELETE CASCADE,
  period TEXT NOT NULL,
  steps INTEGER NOT NULL DEFAULT 1,
  done_at TEXT NOT NULL,
  PRIMARY KEY (date, care_item_id, period)
);
`;

export function openDb(file: string): Database {
  const db = new BetterSqlite3(file);
  db.pragma("foreign_keys = ON");
  if (file !== ":memory:") db.pragma("journal_mode = WAL");
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

/** Columns added after the first release; existing checks predate follow-ups, so 1 step = done. */
function migrate(db: Database): void {
  const has = (table: string, column: string) =>
    (db.pragma(`table_info(${table})`) as { name: string }[]).some((c) => c.name === column);
  if (!has("care_item", "follow_ups")) {
    db.exec("ALTER TABLE care_item ADD COLUMN follow_ups TEXT NOT NULL DEFAULT '[]'");
  }
  if (!has("care_check", "steps")) db.exec("ALTER TABLE care_check ADD COLUMN steps INTEGER NOT NULL DEFAULT 1");
}

let instance: Database | null = null;

/** Process-wide connection, at DATABASE_PATH (default ./data/guy.db). */
export function getDb(): Database {
  if (!instance) {
    const file = process.env.DATABASE_PATH ?? "./data/guy.db";
    if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
    instance = openDb(file);
  }
  return instance;
}

/** Test helper: drop the singleton so the next getDb() opens a fresh database. */
export function resetDbForTests(): void {
  instance?.close();
  instance = null;
}
