// Browser-side helpers for the JSON API.
import type { CareItem, CareItemInput } from "@/lib/careItems";
import type { Check } from "@/lib/checks";

export class ApiError extends Error {
  constructor(public readonly status: number) {
    super(`API error ${status}`);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: init?.body ? { "content-type": "application/json" } : undefined,
    cache: "no-store",
  });
  if (response.status === 401) {
    location.replace("/login");
    throw new ApiError(401);
  }
  if (!response.ok) throw new ApiError(response.status);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const fetchCareItems = () => call<CareItem[]>("/api/care-items");

export const fetchChecks = (date: string) => call<Check[]>(`/api/checks?date=${date}`);

export const putCheck = (body: Check & { date: string; done: boolean }) =>
  call<void>("/api/checks", { method: "PUT", body: JSON.stringify(body) });

export const createCareItem = (input: CareItemInput) =>
  call<CareItem>("/api/care-items", { method: "POST", body: JSON.stringify(input) });

export const updateCareItem = (id: number, input: CareItemInput) =>
  call<CareItem>(`/api/care-items/${id}`, { method: "PUT", body: JSON.stringify(input) });

export const deleteCareItem = (id: number) => call<void>(`/api/care-items/${id}`, { method: "DELETE" });

export const reorderCareItems = (ids: number[]) =>
  call<void>("/api/care-items/reorder", { method: "POST", body: JSON.stringify({ ids }) });
