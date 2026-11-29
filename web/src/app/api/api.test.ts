import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { resetDbForTests } from "@/lib/db";
import { addDays, todayIso } from "@/lib/dates";
import * as items from "./care-items/route";
import * as item from "./care-items/[id]/route";
import * as reorder from "./care-items/reorder/route";
import * as checks from "./checks/route";

const BASE = "https://example.test";

function req(path: string, method = "GET", body?: unknown) {
  return new Request(BASE + path, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const ctx = (id: number | string) => ({ params: Promise.resolve({ id: String(id) }) });

async function create(name: string, periods = ["morning", "supper"]) {
  const response = await items.POST(req("/api/care-items", "POST", { name, details: null, periods }));
  return (await response.json()) as { id: number; name: string };
}

beforeEach(() => {
  vi.stubEnv("DATABASE_PATH", ":memory:");
  resetDbForTests();
});

afterEach(() => {
  resetDbForTests();
  vi.unstubAllEnvs();
});

describe("care items", () => {
  test("create, list, update, delete a care item through the API", async () => {
    const createdResponse = await items.POST(
      req("/api/care-items", "POST", { name: "A", details: "d", periods: ["noon"] }),
    );
    expect(createdResponse.status).toBe(201);
    const created = await createdResponse.json();
    expect(created).toMatchObject({ name: "A", details: "d", periods: ["noon"], position: 1 });

    expect(await (await items.GET()).json()).toEqual([created]);

    const updated = await item.PUT(
      req(`/api/care-items/${created.id}`, "PUT", { name: "B", periods: ["bedtime"] }),
      ctx(created.id),
    );
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({ id: created.id, name: "B", details: null, periods: ["bedtime"] });

    expect((await item.DELETE(req(`/api/care-items/${created.id}`, "DELETE"), ctx(created.id))).status).toBe(204);
    expect(await (await items.GET()).json()).toEqual([]);
    expect((await item.DELETE(req(`/api/care-items/${created.id}`, "DELETE"), ctx(created.id))).status).toBe(404);
  });

  test("POST /api/care-items with empty name → 400", async () => {
    const response = await items.POST(req("/api/care-items", "POST", { name: "", periods: ["noon"] }));
    expect(response.status).toBe(400);
  });

  test("POST /api/care-items with a non-JSON body → 400", async () => {
    const response = await items.POST(new Request(BASE + "/api/care-items", { method: "POST", body: "{" }));
    expect(response.status).toBe(400);
  });

  test("PUT /api/care-items/999 → 404, PUT /api/care-items/abc → 404", async () => {
    const body = { name: "X", periods: ["noon"] };
    expect((await item.PUT(req("/api/care-items/999", "PUT", body), ctx(999))).status).toBe(404);
    expect((await item.PUT(req("/api/care-items/abc", "PUT", body), ctx("abc"))).status).toBe(404);
  });

  test("reorder applies a full ordering and rejects a partial one", async () => {
    const a = await create("A");
    const b = await create("B");

    expect((await reorder.POST(req("/api/care-items/reorder", "POST", { ids: [b.id, a.id] }))).status).toBe(204);
    expect((await (await items.GET()).json()).map((i: { name: string }) => i.name)).toEqual(["B", "A"]);
    expect((await reorder.POST(req("/api/care-items/reorder", "POST", { ids: [a.id] }))).status).toBe(400);
    expect((await reorder.POST(req("/api/care-items/reorder", "POST", { ids: "x" }))).status).toBe(400);
  });
});

describe("checks", () => {
  test("PUT /api/checks then GET /api/checks returns the steps done", async () => {
    const a = await create("A");
    const date = todayIso();

    const put = await checks.PUT(req("/api/checks", "PUT", { date, careItemId: a.id, period: "morning", steps: 1 }));
    expect(put.status).toBe(204);
    expect(await (await checks.GET(req(`/api/checks?date=${date}`))).json()).toEqual([
      { careItemId: a.id, period: "morning", steps: 1 },
    ]);
  });

  test("a care item with a follow-up takes two steps; a client still sending done: true completes it", async () => {
    const response = await items.POST(
      req("/api/care-items", "POST", {
        name: "Pompe",
        periods: ["morning", "supper"],
        followUps: [{ text: "rincer", periods: ["morning"] }],
      }),
    );
    expect(response.status).toBe(201);
    const pump = (await response.json()) as { id: number; followUps: unknown };
    expect(pump.followUps).toEqual([{ text: "rincer", periods: ["morning"] }]);
    const date = todayIso();

    await checks.PUT(req("/api/checks", "PUT", { date, careItemId: pump.id, period: "morning", steps: 1 }));
    await checks.PUT(req("/api/checks", "PUT", { date, careItemId: pump.id, period: "supper", done: true }));
    expect(await (await checks.GET(req(`/api/checks?date=${date}`))).json()).toEqual([
      { careItemId: pump.id, period: "morning", steps: 1 },
      { careItemId: pump.id, period: "supper", steps: 1 },
    ]);

    await checks.PUT(req("/api/checks", "PUT", { date, careItemId: pump.id, period: "morning", done: true }));
    await checks.PUT(req("/api/checks", "PUT", { date, careItemId: pump.id, period: "supper", done: false }));
    expect(await (await checks.GET(req(`/api/checks?date=${date}`))).json()).toEqual([
      { careItemId: pump.id, period: "morning", steps: 2 },
    ]);
  });

  test("PUT /api/checks with malformed date, unknown period, bad steps or unscheduled period → 400", async () => {
    const a = await create("A");
    const base = { date: todayIso(), careItemId: a.id, period: "morning", steps: 1 };

    for (const body of [
      { ...base, date: "2026-13-01" },
      { ...base, period: "lunch" },
      { ...base, steps: -1 },
      { ...base, steps: 1.5 },
      { ...base, steps: "1" },
      { ...base, steps: undefined },
      { ...base, steps: undefined, done: "yes" },
      { ...base, careItemId: "1" },
      { ...base, period: "noon" },
    ]) {
      expect((await checks.PUT(req("/api/checks", "PUT", body))).status, JSON.stringify(body)).toBe(400);
    }
    expect(await (await checks.GET(req(`/api/checks?date=${base.date}`))).json()).toEqual([]);
  });

  test("PUT /api/checks on a deleted item → 404", async () => {
    const a = await create("A");
    await item.DELETE(req(`/api/care-items/${a.id}`, "DELETE"), ctx(a.id));

    const response = await checks.PUT(
      req("/api/checks", "PUT", { date: todayIso(), careItemId: a.id, period: "morning", steps: 1 }),
    );
    expect(response.status).toBe(404);
  });

  test("PUT /api/checks for today + 2 days → 400; today + 1 → 204", async () => {
    const a = await create("A");
    const body = { careItemId: a.id, period: "morning", steps: 1 };

    expect((await checks.PUT(req("/api/checks", "PUT", { ...body, date: addDays(todayIso(), 2) }))).status).toBe(400);
    expect((await checks.PUT(req("/api/checks", "PUT", { ...body, date: addDays(todayIso(), 1) }))).status).toBe(204);
  });

  test("PUT /api/checks for today - 2 days → 400 (past days are read-only)", async () => {
    const a = await create("A");
    const body = { careItemId: a.id, period: "morning", steps: 1, date: addDays(todayIso(), -2) };

    expect((await checks.PUT(req("/api/checks", "PUT", body))).status).toBe(400);
  });

  test("GET /api/checks without a valid date → 400", async () => {
    expect((await checks.GET(req("/api/checks"))).status).toBe(400);
    expect((await checks.GET(req("/api/checks?date=hier"))).status).toBe(400);
  });
});
