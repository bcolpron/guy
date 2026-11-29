import { listChecks, setCheck } from "@/lib/checks";
import { isEditableDate, isIsoDate, todayIso } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { badRequest, json, noContent, notFound, readJson } from "@/lib/http";
import { isPeriod } from "@/lib/periods";

export async function GET(request: Request) {
  const date = new URL(request.url).searchParams.get("date");
  if (!isIsoDate(date)) return badRequest("invalid-date");
  return json(listChecks(getDb(), date));
}

export async function PUT(request: Request) {
  const body = (await readJson(request)) as Record<string, unknown> | undefined;
  const { date, careItemId, period, done } = body ?? {};

  if (!isIsoDate(date) || !isEditableDate(date, todayIso())) return badRequest("invalid-date");
  if (!Number.isInteger(careItemId) || !isPeriod(period) || typeof done !== "boolean") {
    return badRequest("invalid-check");
  }

  const result = setCheck(getDb(), { date, careItemId: careItemId as number, period, done });
  if (result === "not-found") return notFound();
  if (result === "not-scheduled") return badRequest("not-scheduled");
  return noContent();
}
