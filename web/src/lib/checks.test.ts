import { beforeEach, expect, test } from "vitest";
import type { Database } from "better-sqlite3";
import { openDb } from "./db";
import { createCareItem, updateCareItem, type CareItem } from "./careItems";
import { listChecks, setCheck } from "./checks";

let db: Database;
let item: CareItem;

beforeEach(() => {
  db = openDb(":memory:");
  item = createCareItem(db, {
    name: "A",
    details: null,
    periods: ["morning", "supper"],
    followUps: [{ text: "rincer", periods: ["morning"] }],
  });
});

test("records the number of steps done, idempotently; 0 removes the check", () => {
  const check = { date: "2026-11-29", careItemId: item.id, period: "morning" as const };

  expect(setCheck(db, { ...check, steps: 1 })).toBe("ok");
  expect(setCheck(db, { ...check, steps: 1 })).toBe("ok");
  expect(listChecks(db, "2026-11-29")).toEqual([{ careItemId: item.id, period: "morning", steps: 1 }]);

  expect(setCheck(db, { ...check, steps: 2 })).toBe("ok");
  expect(listChecks(db, "2026-11-29")).toEqual([{ careItemId: item.id, period: "morning", steps: 2 }]);

  expect(setCheck(db, { ...check, steps: 0 })).toBe("ok");
  expect(setCheck(db, { ...check, steps: 0 })).toBe("ok");
  expect(listChecks(db, "2026-11-29")).toEqual([]);
});

test("steps beyond the period's step count are capped (follow-up removed meanwhile)", () => {
  setCheck(db, { date: "2026-11-29", careItemId: item.id, period: "supper", steps: 2 });
  setCheck(db, { date: "2026-11-29", careItemId: item.id, period: "morning", steps: 9 });

  expect(listChecks(db, "2026-11-29")).toEqual([
    { careItemId: item.id, period: "morning", steps: 2 },
    { careItemId: item.id, period: "supper", steps: 1 },
  ]);
});

test("rejects unknown item", () => {
  expect(setCheck(db, { date: "2026-11-29", careItemId: 999, period: "morning", steps: 1 })).toBe("not-found");
});

test("rejects period not scheduled for the item", () => {
  expect(setCheck(db, { date: "2026-11-29", careItemId: item.id, period: "noon", steps: 1 })).toBe(
    "not-scheduled",
  );
  expect(listChecks(db, "2026-11-29")).toEqual([]);
});

test("lists checks only for the requested date", () => {
  setCheck(db, { date: "2026-11-29", careItemId: item.id, period: "morning", steps: 1 });
  setCheck(db, { date: "2026-11-30", careItemId: item.id, period: "supper", steps: 1 });

  expect(listChecks(db, "2026-11-30")).toEqual([{ careItemId: item.id, period: "supper", steps: 1 }]);
});

test("follow-ups added after a check do not change what was recorded", () => {
  setCheck(db, { date: "2026-11-29", careItemId: item.id, period: "supper", steps: 1 });
  updateCareItem(db, item.id, {
    name: "A",
    details: null,
    periods: ["morning", "supper"],
    followUps: [{ text: "rincer", periods: ["morning", "supper"] }],
  });

  expect(listChecks(db, "2026-11-29")).toEqual([{ careItemId: item.id, period: "supper", steps: 1 }]);
});
