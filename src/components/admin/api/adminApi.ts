import { apiClient } from "./apiClient";

/*
 * Calls for the admin pages added in December 2026: plans, subscriptions,
 * users, sign-ins and the hiring agent. The server's own words come back as
 * the error message ("Stripe charges USD 29.00 for that price..."), so pages
 * can show them as they are. See docs/admin-api.md in the backend.
 */

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await apiClient(path, init);
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!res.ok) {
    const msg =
      (body && typeof body === "object" && (body.message || body.details || body.error)) ||
      (typeof body === "string" && body) ||
      `The server answered ${res.status}.`;
    throw new Error(String(msg));
  }
  return body as T;
}

const qs = (params: Record<string, string | number | boolean | null | undefined>) => {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== null && v !== undefined && v !== "" && v !== "All") p.set(k, String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : "";
};

// ── plans ──────────────────────────────────────────────────────────────

export type PlanKey = "FREE" | "FREELANCER" | "PRO" | "ELITE" | "TEAM";
export const PLAN_KEYS: PlanKey[] = ["FREE", "FREELANCER", "PRO", "ELITE", "TEAM"];
export const PLAN_LABEL: Record<string, string> = {
  FREE: "Free",
  FREELANCER: "Freelancer",
  PRO: "Pro",
  ELITE: "Elite",
  TEAM: "Team",
};

export interface PlanView {
  planKey: PlanKey;
  exists: boolean;
  name: string | null;
  subtitle: string | null;
  description: string | null;
  amountCents: number | null;
  currency: string | null;
  listPriceLabel: string | null;
  recommended: boolean;
  active: boolean;
  stripePriceId: string | null;
  onSale: boolean;
  subscribers: number;
  rank: number;
  limits: { title: string; items: string[] }[];
  /** Prices for a country, by code ("IN", "SA"). Others, and anyone already paying, get the main price. */
  regionalPrices?: Record<string, RegionalPrice>;
}

export interface RegionalPrice {
  stripePriceId: string | null;
  amountCents: number | null;
  currency: string | null;
}

export interface PlanUpdate {
  name?: string | null;
  subtitle?: string | null;
  description?: string | null;
  amountCents?: number | null;
  currency?: string | null;
  listPriceLabel?: string | null;
  recommended?: boolean | null;
  active?: boolean | null;
  stripePriceId?: string | null;
  skipStripeCheck?: boolean | null;
  /** Replaces all country prices; {} removes them; leave out to keep them. */
  regionalPrices?: Record<string, RegionalPrice> | null;
}

// ── subscriptions ──────────────────────────────────────────────────────

export type PlanSource = "STRIPE" | "ADMIN_GRANT" | "LAUNCH_OFFER" | "FREE";
export const SOURCE_LABEL: Record<string, string> = {
  STRIPE: "Paying",
  ADMIN_GRANT: "Given by admin",
  LAUNCH_OFFER: "Free first month",
  FREE: "Free",
};

export interface SubscriptionRow {
  userId: string;
  email: string;
  name: string | null;
  country: string | null;
  planKey: string;
  planName: string;
  status: string | null;
  source: PlanSource;
  entitled: boolean;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  endsAt: string | null;
  cancelAtPeriodEnd: boolean;
  amountCents: number | null;
  currency: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  adminGrantedAt: string | null;
  adminGrantBy: string | null;
  adminGrantNote: string | null;
  launchOfferEndsAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface HistoryEntry {
  at?: string | null;
  createdAt?: string | null;
  action: string;
  details?: Record<string, unknown> | null;
}

// ── accounts ───────────────────────────────────────────────────────────

export interface Registration {
  userId: string;
  name: string | null;
  email: string;
  signedUpWith: string;
  emailVerified: boolean;
  country: string | null;
  joinedAt: string | null;
  planKey: string | null;
  planName: string | null;
  planSource: string | null;
  planEndsAt: string | null;
  lastSignInAt: string | null;
  signIns30d: number;
  activeSessions: number;
  mailboxes: number;
  policyVersion: string | null;
  policyAcceptedAt: string | null;
}

export interface SignIn {
  at: string;
  userId: string;
  email: string;
  method: string;
  firstSignIn: boolean;
  ip: string | null;
  userAgent: string | null;
  country: string | null;
}

export interface SignInReport {
  days: number;
  total: number;
  uniqueUsers: number;
  uniqueToday: number;
  unique7d: number;
  newAccounts: number;
  byMethod: Record<string, number>;
  byDay: Record<string, number>;
  events: SignIn[];
}

export interface Metric {
  used: number;
  max: number;
  remaining: number;
  period?: string | null;
  resetsAt?: string | null;
}

export interface UsageStatus {
  planKey?: string;
  maxGrants?: number;
  activeGrants?: number;
  /** CVs saved from mail and uploads together: one allowance (mailIngest/bulkIngest repeat it). */
  resumeSaves?: Metric;
  mailIngest?: Metric;
  bulkIngest?: Metric;
  outreach?: Metric;
  search?: Metric;
  interviewSchedule?: Metric;
  jobsThisMonth?: number;
  jobsPerMonth?: number;
  jobsRunning?: number;
  maxConcurrentJobs?: number;
  [k: string]: unknown;
}

export interface AccountOverview {
  account: Registration;
  subscription: SubscriptionRow | null;
  usage: UsageStatus | null;
  agentJobs: JobRow[];
  interviews: { campaigns: number; sessionsByStatus: Record<string, number> };
  anieConversations: number;
  searches30d: number;
  resumesBySource: Record<string, number>;
  mailboxes: { email: string; active: boolean; connectedAt: string | null }[];
  feedback: { rating: number | null; message: string | null; source: string | null; createdAt: string | null; status?: string | null }[];
  recentSignIns: SignIn[];
  history: HistoryEntry[];
}

export interface Platform {
  days: number;
  accounts: { total: number; new: number; verified: number; bySignUp: Record<string, number>; byCountry: Record<string, number> };
  activeUsers: { today: number; last7Days: number; inPeriod: number; signIns: number; byDay: Record<string, number> };
  plans: Record<string, number>;
  /** count: feedback only (Feedback page, sign-out). Support requests are under `support`. */
  feedback: { count: number; rated: number; averageRating: number | null; byRating: Record<string, number>; bySource: Record<string, number> };
  /** Support requests: how many came in this period, and how many are waiting now (any age). */
  support?: { count: number; waiting: number };
  interviews: { campaignsCreated: number; sessionsByStatus: Record<string, number> };
  anie: { conversationsActive: number };
  searches: number;
  resumesBySource: Record<string, number>;
  agent: AgentSummary;
}

// ── hiring agent ───────────────────────────────────────────────────────

export interface AgentSummary {
  days: number;
  jobsTotal: number;
  jobsCreated: number;
  jobsLive: number;
  jobsByStatus: Record<string, number>;
  candidatesByStage: Record<string, number>;
  candidatesTotal: number;
  outreachSent: number;
  interviewsBooked: number;
  tokensSpent: number;
  estimatedAiCostUsd: number;
  topOwners: { userId: string; email: string; jobs: number }[];
}

export interface JobRow {
  id: string;
  title: string;
  ownerUserId: string;
  ownerEmail: string | null;
  market: string | null;
  status: string;
  scope: string | null;
  decisionMode: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  completedAt: string | null;
  pauseReason: string | null;
  lastError: string | null;
  outreachSpent: number;
  outreachGranted: number;
  interviewsSpent: number;
  interviewsGranted: number;
  tokensSpent: number;
  tokensGranted: number;
  estimatedAiCostUsd: number;
  candidates: number;
  candidatesByStage: Record<string, number>;
}

export interface CandidateRow {
  id: string;
  name: string | null;
  email: string | null;
  stage: string;
  stageReason: string | null;
  matchScore: number | null;
  disqualificationReason: string | null;
  lastContactedAt: string | null;
  lastInboundAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface JobDetail {
  job: JobRow;
  candidates: CandidateRow[];
  activity: { at: string | null; action: string; outcome: string | null; summary: string | null; denialCode: string | null; jobCandidateId: string | null }[];
}

// ── calls ──────────────────────────────────────────────────────────────

const json = (body: unknown): RequestInit => ({ body: JSON.stringify(body) });

export const adminApi = {
  // plans
  plans: () => request<PlanView[]>("/api/admin/plans"),
  savePlan: (key: string, update: PlanUpdate) =>
    request<PlanView>(`/api/admin/plans/${key}`, { method: "PUT", ...json(update) }),
  setOnSale: (key: string, active: boolean) =>
    request<PlanView>(`/api/admin/plans/${key}/on-sale?active=${active}`, { method: "POST" }),

  // subscriptions
  subscriptions: (f: { q?: string; plan?: string; source?: string }) =>
    request<SubscriptionRow[]>(`/api/admin/subscriptions${qs(f)}`),
  subscription: (userId: string) =>
    request<{ subscription: SubscriptionRow; history: HistoryEntry[] }>(`/api/admin/subscriptions/${userId}`),
  grant: (userId: string, body: { planKey: string; endsOn: string | null; note: string | null; sendEmail: boolean }) =>
    request<SubscriptionRow>(`/api/admin/subscriptions/${userId}/grant`, { method: "POST", ...json(body) }),
  setEndDate: (userId: string, endsOn: string | null) =>
    request<SubscriptionRow>(`/api/admin/subscriptions/${userId}/end-date`, { method: "PUT", ...json({ endsOn }) }),
  endNow: (userId: string) => request<SubscriptionRow>(`/api/admin/subscriptions/${userId}/end`, { method: "POST" }),
  stripeCancel: (userId: string) =>
    request<SubscriptionRow>(`/api/admin/subscriptions/${userId}/stripe/cancel-at-period-end`, { method: "POST" }),
  stripeReactivate: (userId: string) =>
    request<SubscriptionRow>(`/api/admin/subscriptions/${userId}/stripe/reactivate`, { method: "POST" }),

  // accounts
  registrations: (f: { days?: number; q?: string; verified?: boolean | null }) =>
    request<Registration[]>(`/api/admin/accounts/registrations${qs(f)}`),
  signIns: (f: { days?: number; userId?: string; q?: string }) =>
    request<SignInReport>(`/api/admin/accounts/sign-ins${qs(f)}`),
  overview: (userId: string) => request<AccountOverview>(`/api/admin/accounts/${userId}/overview`),
  platform: (days = 30) => request<Platform>(`/api/admin/accounts/platform?days=${days}`),

  // suspend / let back in (returns the new status)
  toggleStatus: (userId: string) =>
    request<{ status?: string } | null>(`/api/admin/hr/${userId}/toggle-status`, { method: "POST" }),

  // hiring agent
  agentSummary: (days = 30) => request<AgentSummary>(`/api/admin/agent/summary?days=${days}`),
  agentJobs: (f: { status?: string; owner?: string; q?: string }) =>
    request<JobRow[]>(`/api/admin/agent/jobs${qs(f)}`),
  agentJob: (jobId: string) => request<JobDetail>(`/api/admin/agent/jobs/${jobId}`),
};
