/** Hard-coded periods of the day, in display order. */
export const PERIODS = ["morning", "noon", "supper", "bedtime"] as const;

export type Period = (typeof PERIODS)[number];

export const PERIOD_LABELS: Record<Period, string> = {
  morning: "Matin",
  noon: "Midi",
  supper: "Souper",
  bedtime: "Coucher",
};

export function isPeriod(value: unknown): value is Period {
  return typeof value === "string" && (PERIODS as readonly string[]).includes(value);
}
