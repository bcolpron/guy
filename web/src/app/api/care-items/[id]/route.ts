import { deleteCareItem, parseCareItemInput, updateCareItem } from "@/lib/careItems";
import { getDb } from "@/lib/db";
import { badRequest, json, noContent, notFound, readJson } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

async function parseId(context: Context): Promise<number | null> {
  const { id } = await context.params;
  return /^\d+$/.test(id) ? Number(id) : null;
}

export async function PUT(request: Request, context: Context) {
  const id = await parseId(context);
  if (id === null) return notFound();
  const input = parseCareItemInput(await readJson(request));
  if (!input.ok) return badRequest(input.error);
  const updated = updateCareItem(getDb(), id, input.value);
  return updated ? json(updated) : notFound();
}

export async function DELETE(_request: Request, context: Context) {
  const id = await parseId(context);
  if (id === null) return notFound();
  return deleteCareItem(getDb(), id) ? noContent() : notFound();
}
