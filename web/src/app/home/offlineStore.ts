// Offline mode: the last data received from the server and the taps not yet saved on it are kept
// in the device's storage, so the day's list keeps working (and survives an app restart) without
// a connection. Queued taps are sent when the server is reachable again.
import type { CareItem } from "@/lib/careItems";
import type { Check } from "@/lib/checks";
import { addDays } from "@/lib/dates";
import { isPeriod } from "@/lib/periods";
import { ApiError } from "./api";

export type KeyValueStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export type Snapshot = { date: string; items: CareItem[]; checks: Check[] };

const SNAPSHOT_KEY = "guy.snapshot";
const OUTBOX_KEY = "guy.outbox";

function read<T>(storage: KeyValueStorage, key: string): T | null {
  try {
    const raw = storage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

function write(storage: KeyValueStorage, key: string, value: unknown): void {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable: offline mode degrades to the current session only.
  }
}

/** localStorage, or an in-memory stand-in when the browser refuses it (private mode). */
export function deviceStorage(): KeyValueStorage {
  try {
    const probe = "guy.probe";
    localStorage.setItem(probe, probe);
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    const memory = new Map<string, string>();
    return {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => void memory.set(key, value),
      removeItem: (key) => void memory.delete(key),
    };
  }
}

export function saveSnapshot(storage: KeyValueStorage, snapshot: Snapshot): void {
  write(storage, SNAPSHOT_KEY, snapshot);
}

export function loadSnapshot(storage: KeyValueStorage): Snapshot | null {
  const snapshot = read<Snapshot>(storage, SNAPSHOT_KEY);
  return snapshot && Array.isArray(snapshot.items) && Array.isArray(snapshot.checks) ? snapshot : null;
}

/** Taps not yet saved on the server: `pendingKey(date, careItemId, period)` → steps. */
export function outbox(storage: KeyValueStorage): Map<string, number> {
  return new Map(Object.entries(read<Record<string, number>>(storage, OUTBOX_KEY) ?? {}));
}

function writeOutbox(storage: KeyValueStorage, entries: Map<string, number>): void {
  if (entries.size === 0) storage.removeItem(OUTBOX_KEY);
  else write(storage, OUTBOX_KEY, Object.fromEntries(entries));
}

export function queueStep(storage: KeyValueStorage, key: string, steps: number): void {
  writeOutbox(storage, outbox(storage).set(key, steps));
}

/** Removes a queued tap, unless it was changed by a newer tap meanwhile. */
function dequeue(storage: KeyValueStorage, key: string, steps?: number): void {
  const entries = outbox(storage);
  if (steps === undefined || entries.get(key) === steps) {
    entries.delete(key);
    writeOutbox(storage, entries);
  }
}

type QueuedCheck = Check & { date: string };

function parseKey(key: string, steps: number): QueuedCheck | null {
  const match = /^(\d{4}-\d{2}-\d{2})\|(\d+):(\w+)$/.exec(key);
  if (!match || !isPeriod(match[3])) return null;
  return { date: match[1], careItemId: Number(match[2]), period: match[3], steps };
}

export type FlushResult = { offline: boolean; sent: number; rejected: number };

async function flushOnce(
  storage: KeyValueStorage,
  put: (check: QueuedCheck) => Promise<void>,
  today: string,
): Promise<FlushResult> {
  const result: FlushResult = { offline: false, sent: 0, rejected: 0 };
  const oldest = addDays(today, -1); // the server refuses older days
  for (const [key, steps] of outbox(storage)) {
    const check = parseKey(key, steps);
    if (!check || check.date < oldest) {
      dequeue(storage, key);
      continue;
    }
    try {
      await put(check);
      dequeue(storage, key, steps);
      result.sent++;
    } catch (error) {
      if (error instanceof ApiError && error.code) {
        // The app refused it (item deleted, period removed…): it can never be saved.
        dequeue(storage, key, steps);
        result.rejected++;
      } else {
        // No connection, or the server is not answering (proxy error while it restarts): retry later.
        result.offline = !(error instanceof ApiError && error.status === 401);
        return result;
      }
    }
  }
  return result;
}

/**
 * Returns `flush(today)`, which sends the queued taps one at a time. Calls made while a flush is
 * running join it and make it run once more, so a newer tap is always sent after an older one.
 */
export function createFlusher(storage: KeyValueStorage, put: (check: QueuedCheck) => Promise<void>) {
  let running: Promise<FlushResult> | null = null;
  let again = false;

  async function run(today: string): Promise<FlushResult> {
    const total: FlushResult = { offline: false, sent: 0, rejected: 0 };
    do {
      again = false;
      const result = await flushOnce(storage, put, today);
      total.sent += result.sent;
      total.rejected += result.rejected;
      total.offline = result.offline;
      if (result.offline) break;
    } while (again);
    return total;
  }

  return (today: string): Promise<FlushResult> => {
    if (running) {
      again = true;
      return running;
    }
    running = run(today).finally(() => {
      running = null;
    });
    return running;
  };
}
