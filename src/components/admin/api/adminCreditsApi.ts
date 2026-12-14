import { apiClient } from "./apiClient";

/* CREDITS, for the admin pages: settings, what each feature costs, what each
   plan gives, the top-up packs, the profit check, and one account's credits
   (give, take, refund). Every credit amount is a number of credits (two
   decimals at most) except the raw ledger lines, which are in hundredths.

   The server refuses a change that would sell anything at a loss unless
   allowLoss is sent; the page asks first. */

export type CreditSettings = {
  enabled: boolean;
  freeMonthlyCredits: number;
  profileBonusCredits: number;
  profileBonusDays: number;
  mailboxWarnDays: number;
  mailboxGraceDays: number;
  lowBalanceCredits: number;
  updatedAt?: string | null;
  updatedBy?: string | null;
};

export type FeatureRow = {
  feature: string;
  label: string;
  group: string;
  unit: string;
  about: string;
  credits: number;
  defaultCredits: number;
  countries: Record<string, number>;
  changed: boolean;
  costUsd: number;
  updatedAt: string | null;
  updatedBy: string | null;
};

export type PlanCredits = { planKey: string; monthlyCredits: number; includedMailboxes: number; setByAdmin: boolean };

export type PackPrice = { amountMinor: number; currency: string };

export type CreditPack = {
  id?: string;
  code: string;
  name: string;
  description: string | null;
  credits: number;
  validityDays: number;
  prices: Record<string, PackPrice>;
  active: boolean;
  sortOrder: number;
};

export type Floor = { country: string; usdPerCredit: number; cheapestFrom: string };
export type Margin = {
  feature: string;
  country: string;
  priceCredits: number;
  revenueUsd: number;
  costUsd: number;
  margin: number;
  loss: boolean;
  warn: boolean;
};
export type Economics = { floors: Floor[]; margins: Margin[]; losses: string[] };

export type CreditsOverview = {
  settings: CreditSettings;
  features: FeatureRow[];
  plans: PlanCredits[];
  packs: CreditPack[];
  economics: Economics;
};

export type LotView = {
  id: string;
  source: string;
  label: string;
  granted: number;
  remaining: number;
  expired: number;
  grantedAt: string | null;
  expiresAt: string | null;
};

export type Balance = {
  available: number;
  availableHundredths: number;
  debt: number;
  lots: LotView[];
  nextExpiry: string | null;
  nextExpiryAmount: number;
};

/** A raw ledger line: amount and balanceAfter in hundredths of a credit. */
export type LedgerLine = {
  id: string;
  type: string;
  feature: string | null;
  units: number | null;
  amount: number;
  balanceAfter: number;
  source: string | null;
  chargeId: string | null;
  ref: string | null;
  note: string | null;
  actor: string | null;
  at: string;
};

export type ChargeRow = {
  id: string;
  feature: string;
  units: number;
  credits: number;
  refunded: number;
  status: string;
  ref: string | null;
  at: string;
};

export type TopUpRow = {
  id: string;
  packCode: string;
  packName: string;
  credits: number;
  status: string;
  provider: string;
  totalMinor: number;
  currency: string;
  amountShown: string;
  createdAt: string;
  paidAt: string | null;
  expiresAt: string | null;
  refundedMinor: number;
};

export type AccountCredits = {
  userId: string;
  email: string;
  country: string | null;
  plan: PlanCredits;
  balance: Balance;
  history: LedgerLine[];
  charges: ChargeRow[];
  topUps: TopUpRow[];
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await apiClient(path, init);
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!res.ok) {
    const b = body as Record<string, unknown> | string | null;
    const msg =
      (b && typeof b === "object" && (b.message || b.details || b.error)) ||
      (typeof b === "string" && b) ||
      `The server answered ${res.status}.`;
    throw new Error(String(msg));
  }
  return body as T;
}

const put = (body: unknown): RequestInit => ({ method: "PUT", body: JSON.stringify(body) });
const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

/** One id per click: the server gives once however many times it arrives. */
export const requestId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export const adminCreditsApi = {
  overview: () => request<CreditsOverview>("/api/admin/credits"),
  saveSettings: (s: CreditSettings) => request<CreditSettings>("/api/admin/credits/settings", put(s)),
  setPrice: (feature: string, change: { credits?: number; countries?: Record<string, number>; allowLoss?: boolean }) =>
    request<CreditsOverview>(`/api/admin/credits/prices/${encodeURIComponent(feature)}`, put(change)),
  resetPrice: (feature: string) =>
    request<CreditsOverview>(`/api/admin/credits/prices/${encodeURIComponent(feature)}`, { method: "DELETE" }),
  setPlan: (planKey: string, change: { monthlyCredits?: number | null; includedMailboxes?: number | null; allowLoss?: boolean }) =>
    request<CreditsOverview>(`/api/admin/credits/plans/${encodeURIComponent(planKey)}`, put(change)),
  savePack: (code: string, change: Partial<Omit<CreditPack, "code" | "id">> & { allowLoss?: boolean }) =>
    request<CreditsOverview>(`/api/admin/credits/packs/${encodeURIComponent(code)}`, put(change)),
  deletePack: (code: string) =>
    request<CreditsOverview>(`/api/admin/credits/packs/${encodeURIComponent(code)}`, { method: "DELETE" }),

  account: (userId: string) => request<AccountCredits>(`/api/admin/credits/users/${encodeURIComponent(userId)}`),
  grant: (userId: string, credits: number, days: number, note: string, id: string) =>
    request<{ given: boolean; balance: Balance }>(
      `/api/admin/credits/users/${encodeURIComponent(userId)}/grant`,
      post({ credits, days, note, requestId: id }),
    ),
  remove: (userId: string, credits: number, note: string) =>
    request<{ removed: number; balance: Balance }>(
      `/api/admin/credits/users/${encodeURIComponent(userId)}/remove`,
      post({ credits, note }),
    ),
  refundCharge: (chargeId: string, units: number, reason: string) =>
    request<{ refunded: number; balance: Balance }>(
      `/api/admin/credits/charges/${encodeURIComponent(chargeId)}/refund`,
      post({ units, reason }),
    ),
  refundTopUp: (topUpId: string, unusedOnly: boolean, note: string) =>
    request<{ refund: { amountShown: string; creditsTaken: number }; balance: Balance }>(
      `/api/admin/credits/topups/${encodeURIComponent(topUpId)}/refund`,
      post({ unusedOnly, note }),
    ),
};

/** "1,500" or "0.25" */
export const fmtCredits = (n: number | null | undefined) =>
  (Math.round((n ?? 0) * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });

/** A loss refusal from the server: ask before sending allowLoss. */
export const isLossRefusal = (e: unknown) => e instanceof Error && e.message.includes("at a loss");
