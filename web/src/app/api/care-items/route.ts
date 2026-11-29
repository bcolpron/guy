import { createCareItem, listCareItems, parseCareItemInput } from "@/lib/careItems";
import { getDb } from "@/lib/db";
import { badRequest, json, readJson } from "@/lib/http";

export async function GET() {
  return json(listCareItems(getDb()));
}

export async function POST(request: Request) {
  const input = parseCareItemInput(await readJson(request));
  if (!input.ok) return badRequest(input.error);
  return json(createCareItem(getDb(), input.value), 201);
}
