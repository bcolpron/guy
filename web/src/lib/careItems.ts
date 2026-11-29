import type { Database } from "better-sqlite3";
import { isPeriod, PERIODS, type Period } from "./periods";
import type { FollowUp } from "./steps";

export type CareItem = {
  id: number;
  name: string;
  details: string | null;
  periods: Period[];
  followUps: FollowUp[];
  position: number;
};

export type CareItemInput = { name: string; details: string | null; periods: Period[]; followUps: FollowUp[] };

const NAME_MAX = 100;
const DETAILS_MAX = 500;
const FOLLOW_UPS_MAX = 5;
const FOLLOW_UP_TEXT_MAX = 100;

/** Follow-ups in order; each needs a text and a non-empty subset of the item's periods. */
function parseFollowUps(raw: unknown, itemPeriods: Period[]): FollowUp[] | null {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > FOLLOW_UPS_MAX) return null;
  const followUps: FollowUp[] = [];
  for (const entry of raw) {
    if (typeof entry !== "object" || entry === null) return null;
    const { text, periods } = entry as Record<string, unknown>;
    if (typeof text !== "string" || !text.trim() || text.trim().length > FOLLOW_UP_TEXT_MAX) return null;
    if (!Array.isArray(periods) || periods.length === 0 || !periods.every((p) => itemPeriods.includes(p))) {
      return null;
    }
    followUps.push({ text: text.trim(), periods: PERIODS.filter((p) => periods.includes(p)) });
  }
  return followUps;
}

export function parseCareItemInput(
  raw: unknown,
): { ok: true; value: CareItemInput } | { ok: false; error: string } {
  if (typeof raw !== "object" || raw === null) return { ok: false, error: "invalid-body" };
  const { name, details, periods, followUps } = raw as Record<string, unknown>;

  if (typeof name !== "string" || !name.trim() || name.trim().length > NAME_MAX) {
    return { ok: false, error: "invalid-name" };
  }
  if (details !== undefined && details !== null && typeof details !== "string") {
    return { ok: false, error: "invalid-details" };
  }
  const trimmedDetails = typeof details === "string" ? details.trim() : "";
  if (trimmedDetails.length > DETAILS_MAX) return { ok: false, error: "invalid-details" };
  if (!Array.isArray(periods) || periods.length === 0 || !periods.every(isPeriod)) {
    return { ok: false, error: "invalid-periods" };
  }

  const itemPeriods = PERIODS.filter((p) => periods.includes(p));
  const parsedFollowUps = parseFollowUps(followUps, itemPeriods);
  if (!parsedFollowUps) return { ok: false, error: "invalid-follow-ups" };

  return {
    ok: true,
    value: { name: name.trim(), details: trimmedDetails || null, periods: itemPeriods, followUps: parsedFollowUps },
  };
}

type Row = { id: number; name: string; details: string | null; periods: string; follow_ups: string; position: number };

const COLUMNS = "id, name, details, periods, follow_ups, position";

function toCareItem({ follow_ups, ...row }: Row): CareItem {
  return {
    id: row.id,
    name: row.name,
    details: row.details,
    periods: row.periods.split(",") as Period[],
    followUps: JSON.parse(follow_ups) as FollowUp[],
    position: row.position,
  };
}

function findCareItem(db: Database, id: number): CareItem | null {
  const row = db
    .prepare(`SELECT ${COLUMNS} FROM care_item WHERE id = ?`)
    .get(id) as Row | undefined;
  return row ? toCareItem(row) : null;
}

export function listCareItems(db: Database): CareItem[] {
  const rows = db
    .prepare(`SELECT ${COLUMNS} FROM care_item ORDER BY position, id`)
    .all() as Row[];
  return rows.map(toCareItem);
}

export function createCareItem(db: Database, input: CareItemInput): CareItem {
  const { id } = db
    .prepare(
      `INSERT INTO care_item (name, details, periods, follow_ups, position, created_at)
       VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM care_item), ?)
       RETURNING id`,
    )
    .get(
      input.name,
      input.details,
      input.periods.join(","),
      JSON.stringify(input.followUps),
      new Date().toISOString(),
    ) as { id: number };
  return findCareItem(db, id)!;
}

export function updateCareItem(db: Database, id: number, input: CareItemInput): CareItem | null {
  const { changes } = db
    .prepare("UPDATE care_item SET name = ?, details = ?, periods = ?, follow_ups = ? WHERE id = ?")
    .run(input.name, input.details, input.periods.join(","), JSON.stringify(input.followUps), id);
  return changes ? findCareItem(db, id) : null;
}

export function deleteCareItem(db: Database, id: number): boolean {
  return db.prepare("DELETE FROM care_item WHERE id = ?").run(id).changes > 0;
}

/** Applies a full ordering; `ids` must be exactly the set of existing ids. */
export function reorderCareItems(db: Database, ids: number[]): boolean {
  const existing = (db.prepare("SELECT id FROM care_item").all() as { id: number }[]).map((r) => r.id);
  const unique = new Set(ids);
  if (unique.size !== ids.length || ids.length !== existing.length || !existing.every((id) => unique.has(id))) {
    return false;
  }
  const update = db.prepare("UPDATE care_item SET position = ? WHERE id = ?");
  db.transaction(() => ids.forEach((id, index) => update.run(index + 1, id)))();
  return true;
}
