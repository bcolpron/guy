import type { Database } from "better-sqlite3";
import type { Period } from "./periods";
import { stepCount, type FollowUp } from "./steps";

/** Steps done for one care item and period on a date (no row = 0 steps). */
export type Check = { careItemId: number; period: Period; steps: number };

export function listChecks(db: Database, date: string): Check[] {
  return db
    .prepare(
      "SELECT care_item_id AS careItemId, period, steps FROM care_check WHERE date = ? ORDER BY care_item_id, period",
    )
    .all(date) as Check[];
}

/** Sets the steps done for a period, capped to the period's step count; 0 removes the check. Idempotent. */
export function setCheck(
  db: Database,
  { date, careItemId, period, steps }: { date: string; careItemId: number; period: Period; steps: number },
): "ok" | "not-found" | "not-scheduled" {
  const item = db.prepare("SELECT periods, follow_ups FROM care_item WHERE id = ?").get(careItemId) as
    | { periods: string; follow_ups: string }
    | undefined;
  if (!item) return "not-found";
  if (!item.periods.split(",").includes(period)) return "not-scheduled";

  if (steps > 0) {
    const capped = Math.min(steps, stepCount({ followUps: JSON.parse(item.follow_ups) as FollowUp[] }, period));
    db.prepare(
      `INSERT INTO care_check (date, care_item_id, period, steps, done_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (date, care_item_id, period) DO UPDATE SET steps = excluded.steps, done_at = excluded.done_at`,
    ).run(date, careItemId, period, capped, new Date().toISOString());
  } else {
    db.prepare("DELETE FROM care_check WHERE date = ? AND care_item_id = ? AND period = ?").run(
      date,
      careItemId,
      period,
    );
  }
  return "ok";
}
