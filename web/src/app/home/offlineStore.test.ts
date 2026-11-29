import { expect, test } from "vitest";
import { ApiError } from "./api";
import { createFlusher, loadSnapshot, outbox, queueStep, saveSnapshot, type KeyValueStorage } from "./offlineStore";

class MemoryStorage implements KeyValueStorage {
  data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}

const items = [{ id: 1, name: "A", details: null, periods: ["morning" as const], followUps: [], position: 1 }];

test("the last data loaded from the server is kept for offline use", () => {
  const storage = new MemoryStorage();
  expect(loadSnapshot(storage)).toBeNull();

  saveSnapshot(storage, { date: "2026-11-29", items, checks: [{ careItemId: 1, period: "morning", steps: 1 }] });

  expect(loadSnapshot(storage)).toEqual({
    date: "2026-11-29",
    items,
    checks: [{ careItemId: 1, period: "morning", steps: 1 }],
  });
  storage.setItem("guy.snapshot", "{not json");
  expect(loadSnapshot(storage)).toBeNull();
});

test("taps are queued per box, the latest value wins, and survive a restart", () => {
  const storage = new MemoryStorage();
  queueStep(storage, "2026-11-29|1:morning", 1);
  queueStep(storage, "2026-11-29|1:morning", 2);
  queueStep(storage, "2026-11-29|1:noon", 0);

  expect([...outbox(storage)]).toEqual([
    ["2026-11-29|1:morning", 2],
    ["2026-11-29|1:noon", 0],
  ]);
});

type Put = Parameters<typeof createFlusher>[1];

test("flush sends queued taps and removes them once saved", async () => {
  const storage = new MemoryStorage();
  queueStep(storage, "2026-11-29|1:morning", 2);
  queueStep(storage, "2026-11-29|3:bedtime", 0);
  const sent: unknown[] = [];
  const put: Put = async (check) => {
    sent.push(check);
  };

  const result = await createFlusher(storage, put)("2026-11-29");

  expect(sent).toEqual([
    { date: "2026-11-29", careItemId: 1, period: "morning", steps: 2 },
    { date: "2026-11-29", careItemId: 3, period: "bedtime", steps: 0 },
  ]);
  expect(result).toEqual({ offline: false, sent: 2, rejected: 0 });
  expect(outbox(storage).size).toBe(0);
});

test("offline: queued taps stay queued", async () => {
  const storage = new MemoryStorage();
  queueStep(storage, "2026-11-29|1:morning", 1);
  const put: Put = async () => {
    throw new TypeError("Load failed");
  };

  expect(await createFlusher(storage, put)("2026-11-29")).toEqual({ offline: true, sent: 0, rejected: 0 });
  expect(outbox(storage).get("2026-11-29|1:morning")).toBe(1);
});

test("taps the server refuses (item deleted, period removed) are dropped", async () => {
  const storage = new MemoryStorage();
  queueStep(storage, "2026-11-29|1:morning", 1);
  queueStep(storage, "2026-11-29|2:morning", 1);
  const put: Put = async ({ careItemId }) => {
    throw careItemId === 1 ? new ApiError(404, "not-found") : new ApiError(400, "not-scheduled");
  };

  expect(await createFlusher(storage, put)("2026-11-29")).toEqual({ offline: false, sent: 0, rejected: 2 });
  expect(outbox(storage).size).toBe(0);
});

test("errors not coming from the app (proxy 404/502 while it restarts) keep the taps queued", async () => {
  const storage = new MemoryStorage();
  queueStep(storage, "2026-11-29|1:morning", 1);
  const put: Put = async () => {
    throw new ApiError(404);
  };

  expect(await createFlusher(storage, put)("2026-11-29")).toEqual({ offline: true, sent: 0, rejected: 0 });
  expect(outbox(storage).get("2026-11-29|1:morning")).toBe(1);
});

test("taps older than yesterday are dropped without being sent (the server refuses them)", async () => {
  const storage = new MemoryStorage();
  queueStep(storage, "2026-11-27|1:morning", 1);
  queueStep(storage, "2026-11-28|1:morning", 1);
  const sent: string[] = [];
  const put: Put = async ({ date }) => {
    sent.push(date);
  };

  await createFlusher(storage, put)("2026-11-29");

  expect(sent).toEqual(["2026-11-28"]);
  expect(outbox(storage).size).toBe(0);
});

test("a tap made while its previous value is being sent is sent after it, never overwritten", async () => {
  const storage = new MemoryStorage();
  queueStep(storage, "2026-11-29|1:morning", 1);
  const sent: number[] = [];
  let release!: () => void;
  const firstPut = new Promise<void>((resolve) => (release = resolve));
  const put: Put = async ({ steps }) => {
    sent.push(steps);
    if (sent.length === 1) await firstPut;
  };
  const flush = createFlusher(storage, put);

  const first = flush("2026-11-29");
  queueStep(storage, "2026-11-29|1:morning", 2);
  const second = flush("2026-11-29"); // while the first one is still running
  release();
  await Promise.all([first, second]);

  expect(sent).toEqual([1, 2]);
  expect(outbox(storage).size).toBe(0);
});
