import { beforeEach, expect, test } from "vitest";
import type { Database } from "better-sqlite3";
import { openDb } from "./db";
import {
  createCareItem,
  deleteCareItem,
  listCareItems,
  parseCareItemInput,
  reorderCareItems,
  updateCareItem,
  type CareItemInput,
} from "./careItems";
import { listChecks, setCheck } from "./checks";

let db: Database;

beforeEach(() => {
  db = openDb(":memory:");
});

test("creates items at the end and lists them in order", () => {
  const a = createCareItem(db, { name: "A", details: null, periods: ["morning"], followUps: [] });
  const b = createCareItem(db, { name: "B", details: "avec de l'eau", periods: ["noon", "bedtime"], followUps: [] });

  expect(a.position).toBe(1);
  expect(b.position).toBe(2);
  expect(listCareItems(db)).toEqual([a, b]);
  expect(b).toMatchObject({ name: "B", details: "avec de l'eau", periods: ["noon", "bedtime"] });
});

test("rejects input without name or without periods", () => {
  expect(parseCareItemInput({ name: "  ", periods: ["morning"] }).ok).toBe(false);
  expect(parseCareItemInput({ name: "A", periods: [] }).ok).toBe(false);
  expect(parseCareItemInput({ name: "A", periods: ["lunch"] }).ok).toBe(false);
  expect(parseCareItemInput({ name: "x".repeat(101), periods: ["noon"] }).ok).toBe(false);
  expect(parseCareItemInput({ name: "A", details: "x".repeat(501), periods: ["noon"] }).ok).toBe(false);
  expect(parseCareItemInput(null).ok).toBe(false);
});

test("normalises input", () => {
  expect(parseCareItemInput({ name: "  A ", details: "  ", periods: ["bedtime", "morning", "morning"] })).toEqual({
    ok: true,
    value: { name: "A", details: null, periods: ["morning", "bedtime"], followUps: [] },
  });
});

test("follow-ups default to none, are stored in order and must use the item's periods", () => {
  expect(parseCareItemInput({ name: "A", periods: ["morning"] })).toMatchObject({ ok: true, value: { followUps: [] } });

  const parsed = parseCareItemInput({
    name: "Pompe",
    periods: ["morning", "bedtime"],
    followUps: [
      { text: "  rincer ", periods: ["bedtime", "morning"] },
      { text: "ranger", periods: ["bedtime"] },
    ],
  });
  expect(parsed).toEqual({
    ok: true,
    value: {
      name: "Pompe",
      details: null,
      periods: ["morning", "bedtime"],
      followUps: [
        { text: "rincer", periods: ["morning", "bedtime"] },
        { text: "ranger", periods: ["bedtime"] },
      ],
    },
  });

  const item = createCareItem(db, (parsed as { value: CareItemInput }).value);
  expect(listCareItems(db)).toEqual([item]);
  expect(item.followUps.map((f) => f.text)).toEqual(["rincer", "ranger"]);
});

test("rejects invalid follow-ups", () => {
  const base = { name: "A", periods: ["morning", "noon"] };
  for (const followUps of [
    "rincer",
    [{ text: " ", periods: ["morning"] }],
    [{ text: "x".repeat(101), periods: ["morning"] }],
    [{ text: "rincer", periods: [] }],
    [{ text: "rincer", periods: ["supper"] }], // not one of the item's periods
    [{ text: "rincer", periods: ["lunch"] }],
    Array.from({ length: 6 }, () => ({ text: "x", periods: ["morning"] })),
  ]) {
    expect(parseCareItemInput({ ...base, followUps }), JSON.stringify(followUps)).toEqual({
      ok: false,
      error: "invalid-follow-ups",
    });
  }
});

test("updates and returns null for unknown id", () => {
  const a = createCareItem(db, { name: "A", details: null, periods: ["morning"], followUps: [] });

  const followUps = [{ text: "rincer", periods: ["supper" as const] }];
  const updated = updateCareItem(db, a.id, { name: "A2", details: "d", periods: ["supper"], followUps });

  expect(updated).toEqual({ ...a, name: "A2", details: "d", periods: ["supper"], followUps });
  expect(listCareItems(db)).toEqual([updated]);
  expect(updateCareItem(db, 999, { name: "X", details: null, periods: ["noon"], followUps: [] })).toBeNull();
});

test("deleting an item deletes its checks", () => {
  const a = createCareItem(db, { name: "A", details: null, periods: ["morning"], followUps: [] });
  setCheck(db, { date: "2026-11-29", careItemId: a.id, period: "morning", steps: 1 });

  expect(deleteCareItem(db, a.id)).toBe(true);
  expect(deleteCareItem(db, a.id)).toBe(false);
  expect(listCareItems(db)).toEqual([]);
  expect(listChecks(db, "2026-11-29")).toEqual([]);
});

test("reorder applies the given order and rejects partial lists", () => {
  const a = createCareItem(db, { name: "A", details: null, periods: ["morning"], followUps: [] });
  const b = createCareItem(db, { name: "B", details: null, periods: ["morning"], followUps: [] });

  expect(reorderCareItems(db, [b.id, a.id])).toBe(true);
  expect(listCareItems(db).map((i) => i.name)).toEqual(["B", "A"]);
  expect(reorderCareItems(db, [a.id])).toBe(false);
  expect(reorderCareItems(db, [a.id, a.id])).toBe(false);
  expect(reorderCareItems(db, [a.id, 999])).toBe(false);
  expect(listCareItems(db).map((i) => i.name)).toEqual(["B", "A"]);
});
