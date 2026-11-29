import { NextResponse, type NextRequest } from "next/server";
import { getAuthConfig, isValidSession, SESSION_COOKIE, sessionCookie } from "@/lib/auth";

/** URL as seen by the browser: honours the X-Forwarded-* headers set by Traefik. */
function publicUrl(request: NextRequest, pathname: string): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host;
  const proto = request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "");
  return `${proto}://${host}${pathname}`;
}

export function proxy(request: NextRequest) {
  const session = request.cookies.get(SESSION_COOKIE)?.value;

  if (!isValidSession(session, getAuthConfig())) {
    if (request.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    return NextResponse.redirect(publicUrl(request, "/login"));
  }

  // Sliding expiration: every authenticated request renews the cookie.
  const response = NextResponse.next();
  response.cookies.set(sessionCookie(session!));
  return response;
}

export const config = {
  matcher: [
    "/((?!login|api/login|_next/|icons/|manifest\.webmanifest|sw\.js|favicon\.ico).*)",
  ],
};
