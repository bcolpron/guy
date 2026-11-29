import type { Database } from "better-sqlite3";
import type { Period } from "./periods";

export type Check = { careItemId: number; period: Period };

export function listChecks(db: Database, date: string): Check[] {
  return db
    .prepare(
      "SELECT care_item_id AS careItemId, period FROM care_check WHERE date = ? ORDER BY care_item_id, period",
    )
    .all(date) as Check[];
}

/** Marks a period done or not done for a date. Idempotent. */
export function setCheck(
  db: Database,
  { date, careItemId, period, done }: { date: string; careItemId: number; period: Period; done: boolean },
): "ok" | "not-found" | "not-scheduled" {
  const item = db.prepare("SELECT periods FROM care_item WHERE id = ?").get(careItemId) as
    | { periods: string }
    | undefined;
  if (!item) return "not-found";
  if (!item.periods.split(",").includes(period)) return "not-scheduled";

  if (done) {
    db.prepare(
      "INSERT OR IGNORE INTO care_check (date, care_item_id, period, done_at) VALUES (?, ?, ?, ?)",
    ).run(date, careItemId, period, new Date().toISOString());
  } else {
    db.prepare("DELETE FROM care_check WHERE date = ? AND care_item_id = ? AND period = ?").run(
      date,
      careItemId,
      period,
    );
  }
  return "ok";
}
