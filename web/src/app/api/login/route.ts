import { NextResponse } from "next/server";
import { getAuthConfig, isValidCode, sessionCookie, sessionToken } from "@/lib/auth";

const FAILED_LOGIN_DELAY_MS = 1000;

// Failed attempts are queued process-wide: parallel guesses are answered one per second,
// so the code cannot be brute-forced by sending many requests at once.
let failureQueue: Promise<void> = Promise.resolve();

function delayFailure(): Promise<void> {
  failureQueue = failureQueue.then(() => new Promise((resolve) => setTimeout(resolve, FAILED_LOGIN_DELAY_MS)));
  return failureQueue;
}

export async function POST(request: Request) {
  const config = getAuthConfig();
  if (!config) {
    return NextResponse.json({ error: "server-not-configured" }, { status: 500 });
  }

  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  if (!isValidCode(body?.code, config)) {
    await delayFailure();
    return NextResponse.json({ error: "invalid-code" }, { status: 401 });
  }

  const response = new NextResponse(null, { status: 204 });
  response.cookies.set(sessionCookie(sessionToken(config.code, config.secret)));
  return response;
}
