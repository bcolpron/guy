// Pure state helpers for the home page, kept out of the component so they can be unit-tested.
import type { CareItem } from "@/lib/careItems";
import type { Check } from "@/lib/checks";
import type { Period } from "@/lib/periods";

export type DayData = { date: string; items: CareItem[]; checks: Set<string> };

/** Toggles still being saved, keyed by `pendingKey(date, careItemId, period)`. */
export type PendingToggles = Map<string, boolean>;

export const checkKey = (careItemId: number, period: Period) => `${careItemId}:${period}`;

export const pendingKey = (date: string, careItemId: number, period: Period) =>
  `${date}|${checkKey(careItemId, period)}`;

/** Server data for a date, with in-flight toggles laid over it so a racing load cannot undo a tap. */
export function toDayData(date: string, items: CareItem[], checks: Check[], pending: PendingToggles): DayData {
  const set = new Set(checks.map((c) => checkKey(c.careItemId, c.period)));
  const prefix = `${date}|`;
  for (const [key, done] of pending) {
    if (!key.startsWith(prefix)) continue;
    const k = key.slice(prefix.length);
    if (done) set.add(k);
    else set.delete(k);
  }
  return { date, items, checks: set };
}

/** Data loaded for another date must never be displayed (e.g. yesterday's ticks after midnight). */
export function visibleDayData(data: DayData | null, date: string): DayData | null {
  return data?.date === date ? data : null;
}
