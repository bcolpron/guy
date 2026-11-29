// Steps of a care for one period: the care itself, then each follow-up that applies to that period.
import type { Period } from "./periods";

export type FollowUp = { text: string; periods: Period[] };

type WithFollowUps = { followUps: FollowUp[] };

export function followUpsFor(item: WithFollowUps, period: Period): FollowUp[] {
  return item.followUps.filter((f) => f.periods.includes(period));
}

/** Taps needed to complete the period (green check). */
export function stepCount(item: WithFollowUps, period: Period): number {
  return 1 + followUpsFor(item, period).length;
}

/** Step count after a tap: one more step, or back to empty once completed. */
export function nextSteps(steps: number, total: number): number {
  return steps >= total ? 0 : steps + 1;
}
