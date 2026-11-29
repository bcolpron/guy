// Dates are local calendar dates in ISO format (YYYY-MM-DD).
// Arithmetic is done in UTC so daylight saving time never shifts a day.

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parse(iso: string): Date {
  const [, y, m, d] = ISO_DATE.exec(iso)!;
  return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  return parse(value).toISOString().slice(0, 10) === value;
}

export function todayIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function addDays(iso: string, days: number): string {
  const date = parse(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Only "today" can be changed; past and future days are read-only.
 * One day of tolerance each way absorbs device/server clock skew around midnight.
 */
export function isEditableDate(date: string, serverToday: string): boolean {
  return date >= addDays(serverToday, -1) && date <= addDays(serverToday, 1);
}

const titleFormat = new Intl.DateTimeFormat("fr-CA", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function formatDateTitle(iso: string): string {
  const text = titleFormat.format(parse(iso));
  return text.charAt(0).toUpperCase() + text.slice(1);
}
