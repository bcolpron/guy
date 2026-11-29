import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import BetterSqlite3 from "better-sqlite3";
import { afterEach, expect, test } from "vitest";
import { listCareItems } from "./careItems";
import { listChecks } from "./checks";
import { openDb } from "./db";

let dir: string | null = null;

afterEach(() => {
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
  dir = null;
});

test("upgrades a database created before follow-ups: items get none, existing checks stay done", () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "guy-db-"));
  const file = path.join(dir, "old.db");
  const old = new BetterSqlite3(file);
  old.exec(`
    CREATE TABLE care_item (id INTEGER PRIMARY KEY, name TEXT NOT NULL, details TEXT, periods TEXT NOT NULL,
                            position INTEGER NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE care_check (date TEXT NOT NULL, care_item_id INTEGER NOT NULL REFERENCES care_item(id) ON DELETE CASCADE,
                             period TEXT NOT NULL, done_at TEXT NOT NULL, PRIMARY KEY (date, care_item_id, period));
    INSERT INTO care_item VALUES (1, 'A', NULL, 'morning', 1, '2026-11-28T00:00:00Z');
    INSERT INTO care_check VALUES ('2026-11-28', 1, 'morning', '2026-11-28T08:00:00Z');
  `);
  old.close();

  const db = openDb(file);
  expect(listCareItems(db)).toEqual([
    { id: 1, name: "A", details: null, periods: ["morning"], followUps: [], position: 1 },
  ]);
  expect(listChecks(db, "2026-11-28")).toEqual([{ careItemId: 1, period: "morning", steps: 1 }]);
  db.close();

  // Opening again is a no-op.
  openDb(file).close();
});
