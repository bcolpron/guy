import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";
import { sessionToken } from "./lib/auth";

beforeEach(() => {
  vi.stubEnv("ACCESS_CODE", "1234");
  vi.stubEnv("SESSION_SECRET", "s3cret");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

test("unauthenticated page request behind the reverse proxy redirects to the public login URL", () => {
  const request = new NextRequest("http://0.0.0.0:3000/", {
    headers: { "x-forwarded-proto": "https", "x-forwarded-host": "bcolpron.duckdns.org:8001" },
  });

  const response = proxy(request);

  expect(response.status).toBe(307);
  expect(response.headers.get("location")).toBe("https://bcolpron.duckdns.org:8001/login");
});

test("unauthenticated API request gets 401", async () => {
  const response = proxy(new NextRequest("http://localhost:3000/api/care-items"));

  expect(response.status).toBe(401);
});

test("authenticated request passes and renews the cookie", () => {
  const token = sessionToken("1234", "s3cret");
  const request = new NextRequest("http://localhost:3000/", { headers: { cookie: `guy_session=${token}` } });

  const response = proxy(request);

  expect(response.headers.get("x-middleware-next")).toBe("1");
  expect(response.headers.get("set-cookie")).toContain(`guy_session=${token}`);
});
