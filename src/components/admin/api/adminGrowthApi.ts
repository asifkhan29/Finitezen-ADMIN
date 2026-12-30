import { apiClient } from "./apiClient";

/** Who signed up, came, tried and paid, and the links we give to creators (AdminGrowthController). */

export type Period = "today" | "week" | "month" | "all";

export const PERIODS: { value: Period; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "week", label: "Last 7 days" },
  { value: "month", label: "Last 30 days" },
  { value: "all", label: "All time" },
];

export type Sum = { currency: string; amountMinor: number };

export type GrowthRow = {
  userId: string;
  name?: string | null;
  email: string;
  country?: string | null;
  /** What brought them, in words; null when it isn't known. */
  from?: string | null;
  at?: string | null;
  note?: string | null;
  amountMinor?: number | null;
  currency?: string | null;
};

export type ListId =
  | "signups" | "here" | "trialStarted" | "trialEnding" | "trialEnded" | "paid" | "trialPaid" | "noTrial" | "unfinished" | "leaving";

export type GrowthPeople = {
  period: Period;
  counts: Record<ListId, number>;
  lists: Record<ListId, GrowthRow[]>;
  money: Sum[];
};

export type CreatorRow = {
  code: string;
  name: string;
  note?: string | null;
  on: boolean;
  createdAt?: string | null;
  visitors: number;
  signups: number;
  trials: number;
  paid: number;
  money: Sum[];
};

export type Brought = {
  userId: string;
  name?: string | null;
  email: string;
  country?: string | null;
  joinedAt?: string | null;
  trialStartedAt?: string | null;
  trialEndsAt?: string | null;
  paidAt?: string | null;
  money: Sum[];
  planName: string;
  held?: "DEVICE" | "NETWORK" | null;
};

export type CreatorView = {
  period: Period;
  link: CreatorRow;
  opened: Record<string, number>;
  visitorsByDay: Record<string, number>;
  people: Brought[];
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await apiClient(path, init);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(String(body?.message || body?.error || `The server answered ${res.status}.`));
  return body as T;
}

/** "Today" starts at midnight where the admin is. */
const when = (period: Period) =>
  `period=${period}&zone=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC")}`;
const one = (code: string) => `/api/admin/creators/${encodeURIComponent(code)}`;

export const adminGrowthApi = {
  people: (period: Period) => request<GrowthPeople>(`/api/admin/growth?${when(period)}`),
  creators: (period: Period) => request<{ period: Period; links: CreatorRow[] }>(`/api/admin/creators?${when(period)}`),
  creator: (code: string, period: Period) => request<CreatorView>(`${one(code)}?${when(period)}`),
  create: (l: { name: string; code: string; note: string }) =>
    request<CreatorRow>("/api/admin/creators", { method: "POST", body: JSON.stringify(l) }),
  change: (code: string, l: { name?: string; note?: string; on?: boolean }) =>
    request<CreatorRow>(one(code), { method: "PUT", body: JSON.stringify(l) }),
  remove: (code: string) => request<unknown>(one(code), { method: "DELETE" }),
};
