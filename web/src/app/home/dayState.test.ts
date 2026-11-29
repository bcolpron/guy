import { expect, test } from "vitest";
import { checkKey, toDayData, visibleDayData } from "./dayState";

const items = [{ id: 1, name: "A", details: null, periods: ["morning" as const, "noon" as const], position: 1 }];

test("never shows another day's checks under the current date (midnight rollover)", () => {
  const yesterday = toDayData("2026-11-29", items, [{ careItemId: 1, period: "morning" }], new Map());

  expect(visibleDayData(yesterday, "2026-11-30")).toBeNull();
  expect(visibleDayData(yesterday, "2026-11-29")?.checks.has(checkKey(1, "morning"))).toBe(true);
  expect(visibleDayData(null, "2026-11-29")).toBeNull();
});

test("a load that raced a tick keeps the pending tick (and a pending untick)", () => {
  const pending = new Map([
    ["2026-11-29|" + checkKey(1, "noon"), true],
    ["2026-11-29|" + checkKey(1, "morning"), false],
    ["2026-11-30|" + checkKey(1, "morning"), true],
  ]);

  const data = toDayData("2026-11-29", items, [{ careItemId: 1, period: "morning" }], pending);

  expect([...data.checks].sort()).toEqual([checkKey(1, "noon")]);
});
