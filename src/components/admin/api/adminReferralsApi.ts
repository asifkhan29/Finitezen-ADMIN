import { apiClient } from "./apiClient";

/** Refer and earn, and how many accounts per device get free credits (AdminReferralController). */
export type ReferralSettings = {
  on: boolean;
  /** Credits for each friend. */
  credits: number;
  /** Friends one person gets credits for. */
  maxPeople: number;
  /** Days those credits last; 0 = no end. */
  days: number;
  /** New accounts per device that get free credits; 0 = no limit. */
  freePerDevice: number;
  /** New accounts per internet connection in 30 days; 0 = no limit. */
  freePerNetwork: number;
};

export type ReferralRow = {
  inviter: string;
  inviterId: string;
  friend: string;
  friendId: string;
  state: "REWARDED" | "WAITING" | "NOT_COUNTED";
  note?: string | null;
  credits: number;
  at: string;
};

export type HeldAccount = {
  userId: string;
  email: string;
  why: "DEVICE" | "NETWORK";
  at?: string | null;
  others: string[];
};

export type ReferralsPage = {
  settings: ReferralSettings;
  referrals: { rewarded: number; waiting: number; notCounted: number; creditsGiven: number; latest: ReferralRow[] };
  held: HeldAccount[];
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await apiClient(path, init);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(String(body?.message || body?.error || `The server answered ${res.status}.`));
  return body as T;
}

export const adminReferralsApi = {
  page: () => request<ReferralsPage>("/api/admin/referrals"),
  save: (s: ReferralSettings) =>
    request<ReferralSettings>("/api/admin/referrals/settings", { method: "PUT", body: JSON.stringify(s) }),
  release: (userId: string) =>
    request<{ released: boolean }>(`/api/admin/referrals/held/${encodeURIComponent(userId)}/release`, { method: "POST" }),
};
