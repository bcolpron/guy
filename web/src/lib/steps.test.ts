import { expect, test } from "vitest";
import { followUpsFor, nextSteps, stepCount } from "./steps";

const pump = {
  periods: ["morning" as const, "noon" as const, "bedtime" as const],
  followUps: [
    { text: "rincer", periods: ["morning" as const, "bedtime" as const] },
    { text: "ranger", periods: ["bedtime" as const] },
  ],
};

test("a period's steps are the care itself plus the follow-ups that apply to it", () => {
  expect(stepCount(pump, "noon")).toBe(1);
  expect(stepCount(pump, "morning")).toBe(2);
  expect(stepCount(pump, "bedtime")).toBe(3);
  expect(followUpsFor(pump, "bedtime").map((f) => f.text)).toEqual(["rincer", "ranger"]);
  expect(followUpsFor(pump, "noon")).toEqual([]);
});

test("a tap advances one step, and a tap on a completed box empties it", () => {
  expect(nextSteps(0, 1)).toBe(1);
  expect(nextSteps(1, 1)).toBe(0);
  expect(nextSteps(0, 3)).toBe(1);
  expect(nextSteps(2, 3)).toBe(3);
  expect(nextSteps(3, 3)).toBe(0);
  // More steps than now exist (a follow-up was removed meanwhile): counts as completed.
  expect(nextSteps(4, 3)).toBe(0);
});
