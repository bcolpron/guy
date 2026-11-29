import fs from "node:fs";
import path from "node:path";
import BetterSqlite3, { type Database } from "better-sqlite3";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS care_item (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  details TEXT,
  periods TEXT NOT NULL,
  position INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS care_check (
  date TEXT NOT NULL,
  care_item_id INTEGER NOT NULL REFERENCES care_item(id) ON DELETE CASCADE,
  period TEXT NOT NULL,
  done_at TEXT NOT NULL,
  PRIMARY KEY (date, care_item_id, period)
);
`;

export function openDb(file: string): Database {
  const db = new BetterSqlite3(file);
  db.pragma("foreign_keys = ON");
  if (file !== ":memory:") db.pragma("journal_mode = WAL");
  db.exec(SCHEMA);
  return db;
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
