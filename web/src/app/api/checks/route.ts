import { listChecks, setCheck } from "@/lib/checks";
import { isEditableDate, isIsoDate, todayIso } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { badRequest, json, noContent, notFound, readJson } from "@/lib/http";
import { isPeriod } from "@/lib/periods";

/** Upper bound for a step count (the care plus its follow-ups); larger values are capped by setCheck. */
const MAX_STEPS = 99;

export async function GET(request: Request) {
  const date = new URL(request.url).searchParams.get("date");
  if (!isIsoDate(date)) return badRequest("invalid-date");
  return json(listChecks(getDb(), date));
}

export async function PUT(request: Request) {
  const body = (await readJson(request)) as Record<string, unknown> | undefined;
  const { date, careItemId, period, steps, done } = body ?? {};

  if (!isIsoDate(date) || !isEditableDate(date, todayIso())) return badRequest("invalid-date");
  // `done` is what clients from before follow-ups send (a cached app): done = all steps.
  const stepsDone = Number.isInteger(steps) ? (steps as number) : typeof done === "boolean" ? (done ? MAX_STEPS : 0) : -1;
  if (!Number.isInteger(careItemId) || !isPeriod(period) || stepsDone < 0 || stepsDone > MAX_STEPS) {
    return badRequest("invalid-check");
  }

  const result = setCheck(getDb(), { date, careItemId: careItemId as number, period, steps: stepsDone });
  if (result === "not-found") return notFound();
  if (result === "not-scheduled") return badRequest("not-scheduled");
  return noContent();
}
