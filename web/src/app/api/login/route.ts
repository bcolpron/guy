import { NextResponse } from "next/server";
import { getAuthConfig, isValidCode, sessionCookie, sessionToken } from "@/lib/auth";

const FAILED_LOGIN_DELAY_MS = 1000;

export async function POST(request: Request) {
  const config = getAuthConfig();
  if (!config) {
    return NextResponse.json({ error: "server-not-configured" }, { status: 500 });
  }

  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  if (!isValidCode(body?.code, config)) {
    // Slows down guessing.
    await new Promise((resolve) => setTimeout(resolve, FAILED_LOGIN_DELAY_MS));
    return NextResponse.json({ error: "invalid-code" }, { status: 401 });
  }

  const response = new NextResponse(null, { status: 204 });
  response.cookies.set(sessionCookie(sessionToken(config.code, config.secret)));
  return response;
}
