import { apiClient } from "./apiClient";
import type { Period } from "./adminGrowthApi";

/** Who is using the app now, and who used it, how long and what for (AdminLiveController). Times in `ms`. */

export type LivePerson = {
  userId: string;
  name: string | null;
  email: string;
  country: string | null;
  feature: string;
  featureSince: string;
  /** When they came this time. */
  since: string;
  ms: number;
  device: string | null;
};

export type Used = { feature: string; ms: number; opens: number };

export type PersonUse = { userId: string; name: string | null; email: string; visits: number; ms: number; lastAt: string; features: Used[] };

export type AppUsage = {
  /** When this began to be counted; null while there is nothing yet. */
  since: string | null;
  visits: number;
  ms: number;
  people: PersonUse[];
  features: (Used & { people: number })[];
};

export type AppVisit = { start: string; last: string; ms: number; device: string | null; live: boolean; features: Used[] };

async function get<T>(path: string): Promise<T> {
  const res = await apiClient(path);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error((body as { message?: string } | null)?.message || `Request failed (${res.status})`);
  return body as T;
}

const zone = () => encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);

export const adminLiveApi = {
  now: () => get<{ at: string; people: LivePerson[] }>("/api/admin/live"),
  usage: (period: Period) => get<AppUsage>(`/api/admin/live/usage?period=${period}&zone=${zone()}`),
  visits: (userId: string) => get<AppVisit[]>(`/api/admin/live/users/${encodeURIComponent(userId)}`),
};

/** "1 h 20 min", "12 min", "40 sec". */
export function howLong(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} sec`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
}
