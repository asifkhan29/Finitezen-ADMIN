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

/** The periods Home opens with (AdminOverviewService). */
export type HomePeriod = "today" | "yesterday" | "week" | "month" | "quarter" | "year";

/** before: the same in the period just before; null when it wasn't counted then. */
export type Versus = { now: number; before?: number | null };

/** One browser. Visits are kept without a name or an account, so there is never a person here. */
export type VisitorRow = {
  name: string;
  at: string;
  lastAt: string;
  times: number;
  days: number;
  /** Had been here before this period. */
  back: boolean;
  from: string;
  sources: string[];
  page?: string | null;
  campaign?: string | null;
  /** "Android phone"; null for visits from before it was kept (31 December 2026). */
  device?: string | null;
  /** The country the browser's clock is set to. */
  country?: string | null;
};

export type HomePerson = Omit<GrowthRow, "userId"> & {
  /** Null: the account was deleted. */
  userId?: string | null;
  source: string;
  joinedAt?: string | null;
  trialEndsAt?: string | null;
  heardFrom?: string | null;
  device?: string | null;
  did: string[];
  invitedBy?: string | null;
  invitedById?: string | null;
};

export type HomeList = "signups" | "referrals" | "purchases" | "trials";

export type HomeSource = { key: string; name: string; visitors: number; signups: number; trials: number; purchases: number; money: Sum[] };

export type Overview = {
  period: HomePeriod;
  from: string;
  to: string;
  countingSince?: string | null;
  numbers: Record<HomeList | "visitors", Versus>;
  money: Sum[];
  moneyBefore: Sum[];
  /** At most 500 lines a list; `numbers` counts everyone. */
  visitors: VisitorRow[];
  visitorsBefore: VisitorRow[];
  lists: Record<HomeList, HomePerson[]>;
  sources: HomeSource[];
  steps: {
    since: string;
    visitors: number;
    signedUp: number;
    people: number;
    profile: number;
    trial: number;
    used: number;
    paid: number;
    unfinished: number;
  };
  behaviour: {
    newVisitors: number;
    backVisitors: number;
    /** 24 numbers, midnight first, on the admin's clock. */
    hours: number[];
    visitorsByDay: Record<string, number>;
    signupsByDay: Record<string, number>;
    used: Record<string, number>;
    devices: Record<string, number>;
    countries: Record<string, number>;
    heard: Record<string, number>;
    pages: Record<string, number>;
    sites: Record<string, number>;
    campaigns: Record<string, number>;
    /** Of the visitors; devices and countries above are of the people who signed up. An older server leaves them out. */
    visitorDevices?: Record<string, number>;
    visitorCountries?: Record<string, number>;
    /** The middle one of the times it took, in minutes. */
    waits: { toTrial?: number | null; trials: number; toPay?: number | null; payers: number };
  };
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
  if (res.status === 404 && path.startsWith("/api/admin/growth/overview")) {
    throw new Error("The server is older than this page. Put the new server live, then try again.");
  }
  if (!res.ok) throw new Error(String(body?.message || body?.error || `The server answered ${res.status}.`));
  return body as T;
}

/** "Today" starts at midnight where the admin is. */
const when = (period: Period | HomePeriod) =>
  `period=${period}&zone=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC")}`;
const one = (code: string) => `/api/admin/creators/${encodeURIComponent(code)}`;

export const adminGrowthApi = {
  people: (period: Period) => request<GrowthPeople>(`/api/admin/growth?${when(period)}`),
  overview: (period: HomePeriod) => request<Overview>(`/api/admin/growth/overview?${when(period)}`),
  creators: (period: Period) => request<{ period: Period; links: CreatorRow[] }>(`/api/admin/creators?${when(period)}`),
  creator: (code: string, period: Period) => request<CreatorView>(`${one(code)}?${when(period)}`),
  create: (l: { name: string; code: string; note: string }) =>
    request<CreatorRow>("/api/admin/creators", { method: "POST", body: JSON.stringify(l) }),
  change: (code: string, l: { name?: string; note?: string; on?: boolean }) =>
    request<CreatorRow>(one(code), { method: "PUT", body: JSON.stringify(l) }),
  remove: (code: string) => request<unknown>(one(code), { method: "DELETE" }),
};
