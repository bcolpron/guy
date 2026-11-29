import { expect, test } from "vitest";
import { checkKey, toDayData, visibleDayData } from "./dayState";

const items = [
  { id: 1, name: "A", details: null, periods: ["morning" as const, "noon" as const], followUps: [], position: 1 },
];

test("never shows another day's checks under the current date (midnight rollover)", () => {
  const yesterday = toDayData("2026-11-29", items, [{ careItemId: 1, period: "morning", steps: 1 }], new Map());

  expect(visibleDayData(yesterday, "2026-11-30")).toBeNull();
  expect(visibleDayData(yesterday, "2026-11-29")?.steps.get(checkKey(1, "morning"))).toBe(1);
  expect(visibleDayData(null, "2026-11-29")).toBeNull();
});

test("a load that raced a tap keeps the pending step count (including a pending reset)", () => {
  const pending = new Map([
    ["2026-11-29|" + checkKey(1, "noon"), 2],
    ["2026-11-29|" + checkKey(1, "morning"), 0],
    ["2026-11-30|" + checkKey(1, "morning"), 1],
  ]);

  const data = toDayData("2026-11-29", items, [{ careItemId: 1, period: "morning", steps: 1 }], pending);

  expect([...data.steps]).toEqual([[checkKey(1, "noon"), 2]]);
});
