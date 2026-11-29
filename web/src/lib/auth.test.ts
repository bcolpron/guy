import { afterEach, describe, expect, test, vi } from "vitest";
import { getAuthConfig, isValidCode, isValidSession, sessionToken } from "./auth";

const config = { code: "1234", secret: "s3cret" };

afterEach(() => {
  vi.unstubAllEnvs();
});

test("valid session only for the token of the configured code", () => {
  expect(isValidSession(sessionToken("1234", "s3cret"), config)).toBe(true);
  expect(isValidSession(sessionToken("9999", "s3cret"), config)).toBe(false);
  expect(isValidSession(sessionToken("1234", "other"), config)).toBe(false);
  expect(isValidSession("garbage", config)).toBe(false);
  expect(isValidSession(undefined, config)).toBe(false);
});

describe("getAuthConfig", () => {
  test("reads ACCESS_CODE and SESSION_SECRET", () => {
    vi.stubEnv("ACCESS_CODE", "1234");
    vi.stubEnv("SESSION_SECRET", "s3cret");
    expect(getAuthConfig()).toEqual(config);
  });

  test("returns null when ACCESS_CODE or SESSION_SECRET is empty", () => {
    vi.stubEnv("ACCESS_CODE", "");
    vi.stubEnv("SESSION_SECRET", "s3cret");
    expect(getAuthConfig()).toBeNull();

    vi.stubEnv("ACCESS_CODE", "1234");
    vi.stubEnv("SESSION_SECRET", "");
    expect(getAuthConfig()).toBeNull();
  });
});

test("isValidCode and isValidSession are false when config is null", () => {
  expect(isValidCode("", null)).toBe(false);
  expect(isValidCode("1234", null)).toBe(false);
  expect(isValidSession(sessionToken("", ""), null)).toBe(false);
});

test("isValidCode accepts only the configured code", () => {
  expect(isValidCode("1234", config)).toBe(true);
  expect(isValidCode("123", config)).toBe(false);
  expect(isValidCode("", config)).toBe(false);
  expect(isValidCode(1234, config)).toBe(false);
});
