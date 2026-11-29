import { beforeEach, expect, test } from "vitest";
import type { Database } from "better-sqlite3";
import { openDb } from "./db";
import { createCareItem, type CareItem } from "./careItems";
import { listChecks, setCheck } from "./checks";

let db: Database;
let item: CareItem;

beforeEach(() => {
  db = openDb(":memory:");
  item = createCareItem(db, { name: "A", details: null, periods: ["morning", "supper"] });
});

test("set and unset a check, idempotently", () => {
  const check = { date: "2026-11-29", careItemId: item.id, period: "morning" as const };

  expect(setCheck(db, { ...check, done: true })).toBe("ok");
  expect(setCheck(db, { ...check, done: true })).toBe("ok");
  expect(listChecks(db, "2026-11-29")).toEqual([{ careItemId: item.id, period: "morning" }]);

  expect(setCheck(db, { ...check, done: false })).toBe("ok");
  expect(setCheck(db, { ...check, done: false })).toBe("ok");
  expect(listChecks(db, "2026-11-29")).toEqual([]);
});

test("rejects unknown item", () => {
  expect(setCheck(db, { date: "2026-11-29", careItemId: 999, period: "morning", done: true })).toBe("not-found");
});

test("rejects period not scheduled for the item", () => {
  expect(setCheck(db, { date: "2026-11-29", careItemId: item.id, period: "noon", done: true })).toBe(
    "not-scheduled",
  );
  expect(listChecks(db, "2026-11-29")).toEqual([]);
});

test("lists checks only for the requested date", () => {
  setCheck(db, { date: "2026-11-29", careItemId: item.id, period: "morning", done: true });
  setCheck(db, { date: "2026-11-30", careItemId: item.id, period: "supper", done: true });

  expect(listChecks(db, "2026-11-30")).toEqual([{ careItemId: item.id, period: "supper" }]);
});
