import { describe, expect, test } from "vitest";
import { addDays, formatDateTitle, isEditableDate, isIsoDate, todayIso } from "./dates";
import { isPeriod, PERIOD_LABELS, PERIODS } from "./periods";

describe("isIsoDate", () => {
  test("accepts a real calendar date", () => {
    expect(isIsoDate("2026-11-29")).toBe(true);
  });
  test("rejects impossible dates, loose formats and non-strings", () => {
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-1-5")).toBe(false);
    expect(isIsoDate(20261129)).toBe(false);
  });
});

describe("addDays", () => {
  test("crosses year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  test("is not shifted by daylight saving time", () => {
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
    expect(addDays("2026-11-01", -1)).toBe("2026-10-31");
  });
});

test("todayIso uses the local calendar date", () => {
  expect(todayIso(new Date(2026, 10, 29, 23, 59))).toBe("2026-11-29");
});

describe("isEditableDate", () => {
  test("accepts today and tomorrow (device ahead of server around midnight)", () => {
    expect(isEditableDate("2026-11-29", "2026-11-29")).toBe(true);
    expect(isEditableDate("2026-11-30", "2026-11-29")).toBe(true);
  });
  test("accepts yesterday (device behind server around midnight)", () => {
    expect(isEditableDate("2026-11-28", "2026-11-29")).toBe(true);
  });
  test("rejects past days beyond that tolerance (past days are read-only)", () => {
    expect(isEditableDate("2026-11-27", "2026-11-29")).toBe(false);
  });
  test("rejects two days ahead", () => {
    expect(isEditableDate("2026-12-01", "2026-11-29")).toBe(false);
  });
});

test("formatDateTitle renders a capitalised French date", () => {
  expect(formatDateTitle("2026-11-29")).toBe("Dimanche 29 novembre 2026");
});

describe("periods", () => {
  test("are ordered with French labels", () => {
    expect(PERIODS).toEqual(["morning", "noon", "supper", "bedtime"]);
    expect(PERIOD_LABELS).toEqual({ morning: "Matin", noon: "Midi", supper: "Souper", bedtime: "Coucher" });
  });
  test("isPeriod accepts only known periods", () => {
    expect(isPeriod("noon")).toBe(true);
    expect(isPeriod("lunch")).toBe(false);
  });
});
