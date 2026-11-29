import { NextResponse } from "next/server";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const noContent = () => new NextResponse(null, { status: 204 });
export const badRequest = (error: string) => json({ error }, 400);
export const notFound = () => json({ error: "not-found" }, 404);

/** Parsed JSON body, or undefined when the body is not valid JSON. */
export async function readJson(request: Request): Promise<unknown> {
  return request.json().catch(() => undefined);
}
