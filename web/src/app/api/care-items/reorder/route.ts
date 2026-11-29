import { reorderCareItems } from "@/lib/careItems";
import { getDb } from "@/lib/db";
import { badRequest, noContent, readJson } from "@/lib/http";

export async function POST(request: Request) {
  const body = (await readJson(request)) as { ids?: unknown } | undefined;
  const ids = body?.ids;
  if (!Array.isArray(ids) || !ids.every((id) => Number.isInteger(id))) return badRequest("invalid-ids");
  return reorderCareItems(getDb(), ids) ? noContent() : badRequest("invalid-ids");
}
