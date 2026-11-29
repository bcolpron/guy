import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST } from "./route";

function login(code: unknown) {
  return POST(
    new Request("https://example.test/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
    }),
  );
}

beforeEach(() => {
  vi.stubEnv("ACCESS_CODE", "1234");
  vi.stubEnv("SESSION_SECRET", "s3cret");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

test("correct code sets a long-lived, HttpOnly, Secure, strict session cookie", async () => {
  const response = await login("1234");

  expect(response.status).toBe(204);
  const cookie = response.headers.get("set-cookie") ?? "";
  expect(cookie).toMatch(/^guy_session=[0-9a-f]{64};/);
  expect(cookie).toContain("HttpOnly");
  expect(cookie).toContain("Secure");
  expect(cookie.toLowerCase()).toContain("samesite=strict");
  expect(cookie).toContain("Max-Age=34560000");
  expect(cookie).toContain("Path=/");
});

test("wrong code is rejected after a delay, without cookie", async () => {
  vi.useFakeTimers();
  let settled = false;
  const pending = login("0000").then((r) => {
    settled = true;
    return r;
  });

  await vi.advanceTimersByTimeAsync(900);
  expect(settled).toBe(false);
  await vi.advanceTimersByTimeAsync(200);
  const response = await pending;

  expect(response.status).toBe(401);
  expect(response.headers.get("set-cookie")).toBeNull();
});

test("missing env config refuses every login", async () => {
  vi.stubEnv("ACCESS_CODE", "");
  const response = await login("");

  expect(response.status).toBe(500);
  expect(response.headers.get("set-cookie")).toBeNull();
});
