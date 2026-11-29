import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "guy_session";
export const SESSION_MAX_AGE = 400 * 24 * 3600; // seconds; browsers cap cookies at 400 days

export type AuthConfig = { code: string; secret: string };

/** Null when the server is not configured: every login is then refused. */
export function getAuthConfig(): AuthConfig | null {
  const code = process.env.ACCESS_CODE ?? "";
  const secret = process.env.SESSION_SECRET ?? "";
  return code && secret ? { code, secret } : null;
}

/** Session value: changing ACCESS_CODE or SESSION_SECRET invalidates every device. */
export function sessionToken(code: string, secret: string): string {
  return createHmac("sha256", secret).update(code).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function isValidCode(candidate: unknown, config: AuthConfig | null): boolean {
  return !!config && typeof candidate === "string" && candidate !== "" && safeEqual(candidate, config.code);
}

export function isValidSession(cookieValue: string | undefined, config: AuthConfig | null): boolean {
  return !!config && !!cookieValue && safeEqual(cookieValue, sessionToken(config.code, config.secret));
}

export function sessionCookie(value: string) {
  return {
    name: SESSION_COOKIE,
    value,
    httpOnly: true,
    secure: true,
    sameSite: "strict" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE,
  };
}
