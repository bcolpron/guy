// Browser-side helpers for the JSON API.
import type { CareItem, CareItemInput } from "@/lib/careItems";
import type { Check } from "@/lib/checks";

/**
 * An HTTP error. `code` is the app's own error code (`{ error }` body): without it, the response did
 * not come from the app (e.g. the proxy answering while the app restarts).
 */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(`API error ${status}${code ? ` (${code})` : ""}`);
  }
}

/** A request that got no usable answer: no connection, timeout, or an error not from the app. */
export const isUnreachable = (error: unknown) => !(error instanceof ApiError && (error.code || error.status === 401));

const TIMEOUT_MS = 10_000;

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: init?.body ? { "content-type": "application/json" } : undefined,
    cache: "no-store",
    // Wi-Fi up but no route to the server: give up instead of hanging.
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 401) {
    location.replace("/login");
    throw new ApiError(401);
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
    throw new ApiError(response.status, typeof body?.error === "string" ? body.error : undefined);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const fetchCareItems = () => call<CareItem[]>("/api/care-items");

export const fetchChecks = (date: string) => call<Check[]>(`/api/checks?date=${date}`);

export const putCheck = (body: Check & { date: string }) =>
  call<void>("/api/checks", { method: "PUT", body: JSON.stringify(body) });

export const createCareItem = (input: CareItemInput) =>
  call<CareItem>("/api/care-items", { method: "POST", body: JSON.stringify(input) });

export const updateCareItem = (id: number, input: CareItemInput) =>
  call<CareItem>(`/api/care-items/${id}`, { method: "PUT", body: JSON.stringify(input) });

export const deleteCareItem = (id: number) => call<void>(`/api/care-items/${id}`, { method: "DELETE" });

export const reorderCareItems = (ids: number[]) =>
  call<void>("/api/care-items/reorder", { method: "POST", body: JSON.stringify({ ids }) });
