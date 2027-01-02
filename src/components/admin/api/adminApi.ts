import { apiClient } from "./apiClient";

/*
 * Calls for the admin pages added in December 2026: plans, subscriptions,
 * users, sign-ins and the hiring agent. The server's own words come back as
 * the error message ("Stripe charges USD 29.00 for that price..."), so pages
 * can show them as they are. See docs/admin-api.md in the backend.
 */

/** One kind of data an account deletion removes, with how many. */
export interface DeletionItem {
  key: string;
  label: string;
  count: number;
}

/** What deleting an account would remove, and whether it can be deleted now. */
export interface DeletionPreview {
  userId: string;
  name: string | null;
  email: string | null;
  country: string | null;
  planName: string;
  canDelete: boolean;
  /** Why it can't be deleted now (still paying, or an admin account); null when it can. */
  blockedBecause: string | null;
  willRemove: DeletionItem[];
  kept: string[];
}

export interface AccountDeleted {
  userId: string;
  email: string | null;
  removed: DeletionItem[];
  /** Stored CV files and interview videos, removed in the background. */
  filesToRemove: number;
  kept: string[];
}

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

/**
 * The plans since the pricing sheet (December 2026): Free Forever, Starter,
 * Growth and Agency (keys FREE, FREELANCER_PRO, FREELANCER_ELITE, AGENCY_PRO).
 * Lite, Agency Elite and Company are retired: not sold or given, listed only
 * while someone is still on one, and removable on the Plans page. TEST is the
 * test user: never sold or listed as a plan, switched on per person (UserDetail).
 */
export type PlanKey = "FREE" | "LITE" | "FREELANCER_PRO" | "FREELANCER_ELITE" | "AGENCY_PRO" | "AGENCY_ELITE" | "COMPANY";
export const PLAN_KEYS: PlanKey[] = ["FREE", "LITE", "FREELANCER_PRO", "FREELANCER_ELITE", "AGENCY_PRO", "AGENCY_ELITE", "COMPANY"];
/** What an admin can give: the sheet's paid plans. Free is "end their plan"; a test user has its own switch. */
export const GRANTABLE: PlanKey[] = ["FREELANCER_PRO", "FREELANCER_ELITE", "AGENCY_PRO"];
/** Dropped by the pricing sheet: never sold or given again; anyone on one keeps it until it ends. */
export const RETIRED: PlanKey[] = ["LITE", "AGENCY_ELITE", "COMPANY"];

/** Any spelling (today's key, the old key, the role) -> today's key. Unknown -> as given, upper case. */
const PLAN_CODES: Record<string, string> = {
  FREE: "FREE", NORMAL: "FREE", NONE: "FREE", ROLE_NORMAL_HR: "FREE",
  LITE: "LITE", ROLE_LITE_HR: "LITE",
  FREELANCER_PRO: "FREELANCER_PRO", ROLE_FREELANCER_PRO_HR: "FREELANCER_PRO", FREELANCER: "FREELANCER_PRO", ROLE_FREELANCER_HR: "FREELANCER_PRO",
  FREELANCER_ELITE: "FREELANCER_ELITE", ROLE_FREELANCER_ELITE_HR: "FREELANCER_ELITE", PRO: "FREELANCER_ELITE", ROLE_PRO_HR: "FREELANCER_ELITE",
  AGENCY_PRO: "AGENCY_PRO", ROLE_AGENCY_PRO_HR: "AGENCY_PRO", ELITE: "AGENCY_PRO", ROLE_ELITE_HR: "AGENCY_PRO",
  AGENCY_ELITE: "AGENCY_ELITE", ROLE_AGENCY_ELITE_HR: "AGENCY_ELITE", TEAM: "AGENCY_ELITE", ROLE_TEAM_HR: "AGENCY_ELITE",
  COMPANY: "COMPANY", ROLE_COMPANY_HR: "COMPANY",
  TEST: "TEST", ROLE_TEST_HR: "TEST",
};
export function planCodeOf(key?: string | null): string {
  const k = (key || "").trim().toUpperCase().replace(/\s+/g, "_");
  return PLAN_CODES[k] || k;
}

const NAMES: Record<string, string> = {
  FREE: "Free",
  LITE: "Lite",
  // The pricing sheet's names (December 2026): Starter, Growth, Agency.
  FREELANCER_PRO: "Starter",
  FREELANCER_ELITE: "Growth",
  AGENCY_PRO: "Agency",
  AGENCY_ELITE: "Agency Elite",
  COMPANY: "Company",
  TEST: "Test user",
};
/** A plan's name by any spelling of its key: PLAN_LABEL["PRO"] is "Growth". */
export const PLAN_LABEL: Record<string, string> = Object.fromEntries(
  Object.entries(PLAN_CODES).map(([k, code]) => [k, NAMES[code]]),
);
/** Plan pills and filters: the sheet's plans, the test user, then the retired plans (people may still be on one). */
export const PLAN_FILTERS: string[] = [...PLAN_KEYS.filter((k) => !RETIRED.includes(k)), "TEST", ...RETIRED];
/** A plan filter's label: "Test users", "Lite (retired)". */
export function planFilterLabel(k: string): string {
  if (k === "TEST") return "Test users";
  return (RETIRED as string[]).includes(k) ? `${PLAN_LABEL[k]} (retired)` : PLAN_LABEL[k] || k;
}

export interface PlanView {
  /** A built-in plan's key, or the key of a plan an admin added ("SOLO_PRO_YEARLY"). */
  planKey: PlanKey | string;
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
  /** "FREE" | "FREELANCER" | "AGENCY" | "COMPANY". Optional: an older backend. */
  category?: string;
  /** Coming soon: can be named, priced and given, but not put on sale. */
  comingSoon?: boolean;
  /** A plan an admin added: its own key, name and prices, and the limits of baseTier. */
  added?: boolean;
  /** The built-in plan whose limits an added plan uses ("FREELANCER_PRO"); null for a built-in plan. */
  baseTier?: string | null;
  /** That plan's name ("Starter"). */
  baseName?: string | null;
  /**
   * It can be removed now: an added plan nobody has, had or paid for, never on
   * sale; or a retired plan off sale that nobody pays for (anyone on it through
   * a grant or the launch month is moved to the plan you pick).
   */
  deletable?: boolean;
  /** Lite, Agency Elite or Company: dropped by the pricing sheet. Optional: an older backend. */
  retired?: boolean;
  /**
   * Razorpay plans to make again: the server's keys don't know them (made in test mode), or they charge another
   * amount than the price. "monthly" is India's, "US monthly" the US's.
   */
  razorpayPlansGone?: string[];
  /** People Razorpay still charges the price plus the 18% GST that was added until January 2027. */
  payingOldGst?: number;
  /** Billed yearly ("2 months free"): the year's amount and its Stripe price. Optional: an older backend. */
  yearlyAmountCents?: number | null;
  yearlyStripePriceId?: string | null;
  /** Why it can't be removed now, in words; null when it can (or for Free, Starter, Growth and Agency). */
  notDeletableBecause?: string | null;
}

/**
 * POST /api/admin/plans: a new plan with its own key and name, and the limits
 * of a built-in paid plan (baseTier). It starts off sale; prices and putting
 * it on sale are the usual Edit and Put on sale.
 */
export interface PlanCreate {
  planKey: string;
  baseTier: string;
  name: string;
  subtitle?: string | null;
  description?: string | null;
}

/** A new plan's key from its name: "Solo Pro (yearly)" -> "SOLO_PRO_YEARLY". */
export function planKeyFromName(name: string): string {
  const k = name
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase()
    .slice(0, 40)
    .replace(/_+$/g, "");
  return /^[A-Z]/.test(k) ? k : k ? `PLAN_${k}`.slice(0, 40) : "";
}

/** Keys a new plan can't take: the built-in plans', their old keys, the test user's. */
const TAKEN_KEYS = new Set([...Object.keys(PLAN_CODES), "NONE"]);

/** Null when the key can be used for a new plan; otherwise why not. The server checks it again. */
export function newPlanKeyProblem(key: string): string | null {
  if (!/^[A-Z][A-Z0-9_]{2,39}$/.test(key)) {
    return "Use 3 to 40 capital letters, digits and _, starting with a letter, like SOLO_PRO_YEARLY.";
  }
  if (TAKEN_KEYS.has(key) || key.startsWith("ROLE_")) return "A built-in plan uses that key. Pick another.";
  return null;
}

export interface RegionalPrice {
  stripePriceId: string | null;
  amountCents: number | null;
  currency: string | null;
  /** The Razorpay plan ("plan_…") that charges this price monthly, in this country's money. */
  razorpayPlanId?: string | null;
  /** Billed yearly in this country: the year's amount, and the Stripe price / Razorpay plan that charge it. */
  yearlyAmountCents?: number | null;
  yearlyStripePriceId?: string | null;
  yearlyRazorpayPlanId?: string | null;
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
  /** Billed yearly: the year's amount (0 removes it) and its Stripe price ("" removes it). Leave out to keep them. */
  yearlyAmountCents?: number | null;
  yearlyStripePriceId?: string | null;
}

// ── subscriptions ──────────────────────────────────────────────────────

export type PlanSource = "STRIPE" | "RAZORPAY" | "ADMIN_GRANT" | "LAUNCH_OFFER" | "FREE";
export const SOURCE_LABEL: Record<string, string> = {
  STRIPE: "Paying",
  RAZORPAY: "Paying · Razorpay",
  RAZORPAY_TEST: "Test payment",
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
  /** Set while they pay through Razorpay. */
  razorpaySubscriptionId?: string | null;
  /** "Paid" in Razorpay's test mode: they have the plan, but no money was taken. */
  paidInTest?: boolean;
  /** The Stripe or Razorpay subscription they paid through before it ended (null if they never paid). */
  endedSubscriptionId?: string | null;
  adminGrantedAt: string | null;
  adminGrantBy: string | null;
  adminGrantNote: string | null;
  launchOfferEndsAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/** The last payment on a paid plan: what a refund goes back against. Amounts in cents / paise / halalas. */
export interface LastPayment {
  provider: "STRIPE" | "RAZORPAY";
  /** Stripe invoice id (in_...) or Razorpay payment id (pay_...). */
  reference: string;
  amountPaid: number;
  alreadyRefunded: number;
  currency: string | null;
  paidAt: string | null;
  /** That month's plan credits, and how many are still unused (null with credits off). */
  planCredits?: number | null;
  planCreditsLeft?: number | null;
  /** What the unused credits are worth: the refund that leaves nothing owed. */
  unusedOnly?: number | null;
  daysSincePaid?: number | null;
  /** Paid more than 7 days ago: a refund needs "Refund anyway". */
  pastRefundWindow?: boolean;
  /**
   * A yearly payment: one month at the monthly price. A refund charges the months they've had at this, so the
   * "2 months free" is only for a whole year. Null when billed monthly (or an older backend).
   */
  yearlyMonthPrice?: number | null;
}

export interface EndPaidNowResult {
  subscription: SubscriptionRow;
  lastPayment: LastPayment | null;
  refund: { provider: string; refundId: string | null; amount: number; currency: string | null; status: string | null } | null;
  /** Set when a refund was asked for but not made: the plan has still ended. */
  refundProblem: string | null;
}

/** One account in the plan move's report. */
export interface PlanMovePerson {
  userId: string;
  email: string | null;
  was: string | null;
  renews?: string | null;
  note?: string | null;
  result?: string | null;
}

/** GET /api/admin/subscriptions/plan-move (PlanRenameMigration.report). */
export interface PlanMoveRecord {
  status: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  report: {
    accountsChecked?: number;
    movedToFree?: number;
    movedFrom?: Record<string, number>;
    stripePayersMoved?: PlanMovePerson[];
    talentVision?: PlanMovePerson[];
    rolesCorrected?: number;
    planRows?: string[];
    problems?: string[];
  } | null;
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
  /** When they last used the app, not only signed in. Older servers don't send these three. */
  lastActiveAt?: string | null;
  live?: boolean;
  /** The part of the app they are on, when live. */
  liveOn?: string | null;
  /** The one country the account hires for, chosen once; null until then. Older servers don't send it. */
  hiringCountry?: string | null;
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
  /** Full mailboxes: what the plan includes, what is taken, and what is switched on. */
  maxGrants?: number;
  totalGrantsConnected?: number;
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
  /** The paid plans on credits: no number of roles a month; jobsPerMonth isn't a limit then. */
  jobsNoMonthlyLimit?: boolean;
  jobsRunning?: number;
  maxConcurrentJobs?: number;
  [k: string]: unknown;
}

export interface AccountOverview {
  account: Registration;
  subscription: SubscriptionRow | null;
  usage: UsageStatus | null;
  /** What brought them, in words; null when it isn't known (or from an older server). */
  cameFrom?: string | null;
  agentJobs: JobRow[];
  interviews: { campaigns: number; sessionsByStatus: Record<string, number> };
  anieConversations: number;
  searches30d: number;
  resumesBySource: Record<string, number>;
  /** light: the free one. paused: their plan ended, so it was removed at Nylas. */
  mailboxes: { email: string; active: boolean; light?: boolean; paused?: boolean; connectedAt: string | null }[];
  feedback: { rating: number | null; message: string | null; source: string | null; createdAt: string | null; status?: string | null; phone?: string | null }[];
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
  /**
   * The owner's credits pay for each email and interview, so the ...Granted numbers are no
   * limit: show what was sent, not "0 of 3,600". Missing from a server not updated yet.
   */
  paidInCredits?: boolean;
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

// ── AI interviews ──────────────────────────────────────────────────────

/** WAITING: booked, the link works or opens later. NOT_TAKEN: it closed and nobody came. NO_SCORE: ended without one. */
export type InterviewState = "WAITING" | "RUNNING" | "DONE" | "NOT_TAKEN" | "NO_SCORE";

/** What one interview used. talk: the interview itself. grade: marking it. */
export interface InterviewUse {
  calls: number;
  tokensIn: number;
  tokensOut: number;
  talkCalls: number;
  talkIn: number;
  talkOut: number;
  gradeCalls: number;
  gradeIn: number;
  gradeOut: number;
  spokenChars: number;
  listenedSeconds: number;
  aiUsd: number;
  voiceUsd: number;
  costUsd: number;
}

export interface InterviewRow {
  id: string;
  state: InterviewState;
  candidateName: string | null;
  candidateEmail: string | null;
  role: string | null;
  company: string | null;
  round: string | null;
  level: string | null;
  /** AGENT, RECRUITER or ANIE; null when an old booking can't tell. */
  bookedBy: string | null;
  jobId: string | null;
  ownerUserId: string | null;
  ownerEmail: string | null;
  bookedAt: string | null;
  opensAt: string | null;
  closesAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
  seconds: number | null;
  maxMinutes: number | null;
  questionsAsked: number;
  maxQuestions: number | null;
  verdict: "PASS" | "FAIL" | null;
  score: number | null;
  /** Null: booked without credits. used is 0 until settled. */
  credits: { held: number; used: number; back: number; settled: boolean } | null;
  /** Null: not known (before it was counted, or nobody took it). */
  use: InterviewUse | null;
}

export interface InterviewsView {
  days: number;
  /** The whole period, whatever is searched for. */
  totals: {
    booked: number;
    waiting: number;
    running: number;
    done: number;
    notTaken: number;
    noScore: number;
    passed: number;
    failed: number;
    minutes: number;
    creditsUsed: number;
    creditsHeld: number;
    creditsBack: number;
    /** How many of them have their use counted. */
    counted: number;
    calls: number;
    tokensIn: number;
    tokensOut: number;
    aiUsd: number;
    voiceUsd: number;
    costUsd: number;
    bookedBy: Record<string, number>;
  };
  rows: InterviewRow[];
  /** How many match; rows holds the newest 500 of them. */
  matching: number;
  /** There are more in the period than are read at once (3,000). */
  more: boolean;
  people: { userId: string; email: string | null; booked: number; done: number; minutes: number; creditsUsed: number; tokens: number; costUsd: number }[];
}

export interface InterviewDetailView {
  row: InterviewRow;
  jobTitle: string | null;
  answers: number;
  leftThePage: number;
  reconnects: number;
  tookOver: number;
  onPhone: boolean;
}

/** Which payment services take new purchases (Payments page). */
export interface PaymentSettingsView {
  /** Razorpay charges India's prices. Off: no new purchases through it. */
  razorpayOn: boolean;
  /** Razorpay charges US and Saudi prices in dollars and riyals (international payments). Missing on an older server. */
  razorpayAbroadOn?: boolean;
  /** Stripe can charge US and Saudi prices where Razorpay doesn't. */
  stripeOn: boolean;
  /** The server has Razorpay's keys; without them the switch does nothing. */
  razorpaySetUp: boolean;
  stripeSetUp: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
  /**
   * Which Razorpay keys the server has ("LIVE" real money, "TEST" none moves,
   * null none), and when its last message came or was refused (wrong secret).
   */
  razorpay?: { mode: "LIVE" | "TEST" | null; lastEventAt: string | null; lastEvent: string | null; lastRefusedAt: string | null } | null;
  /** Country by country: who would charge each paid plan; canBuy false = no buy buttons there. */
  countries: {
    code: string;
    name: string;
    canBuy: boolean;
    plans: {
      planKey: string;
      name: string | null;
      amountCents: number | null;
      currency: string | null;
      service: "RAZORPAY" | "STRIPE" | "NONE";
      /** When service is NONE: why it can't be bought there (keys, switch, missing Razorpay plan). */
      why?: string | null;
    }[];
  }[];
}

/** OPEN: every plan from minPlan up. TESTING: test users only. CLOSED: nobody, test users included. */
export type FeatureStage = "OPEN" | "TESTING" | "CLOSED";

/** One feature an admin can switch (Features page). */
export interface FeatureLine {
  /** GLOBAL_SEARCH, LINKEDIN_CHECK, DEEP_MAIL_SCAN */
  key: string;
  label: string;
  /** What it is and what switching it changes. */
  about: string;
  /** The first plan that has it when it is open: "ROLE_NORMAL_HR" = every plan. */
  minPlan: string;
  minPlanName: string;
  stage: FeatureStage;
  /** The stage written in the code, used until an admin chooses another. */
  defaultStage: FeatureStage;
  /** An admin chose the stage (false = the default). */
  changed: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface FeaturesView {
  features: FeatureLine[];
  /** How many accounts are test users now. */
  testUsers: number;
}

/**
 * One kind of account with its own limits: the sheet's plans and test users;
 * a retired plan (Lite, Company, Agency Elite) only while someone is on it;
 * and, while credits are off, FREE_AFTER_TRIAL (Free once its first month is
 * over) and FREELANCER_PRO_IN (Starter at the India price), which set some
 * numbers themselves and follow their plan for the rest.
 */
export interface PlanLimitVersion {
  /** FREE, FREE_AFTER_TRIAL, LITE, FREELANCER_PRO, FREELANCER_PRO_IN ... TEST */
  key: string;
  label: string;
  tier: string;
  /** The plan it follows for the limits it doesn't set itself; null for a plan. */
  follows: string | null;
  followsLabel: string | null;
  /** How many of its limits an admin has set. */
  changed: number;
  updatedAt: string | null;
  updatedBy: string | null;
  /** Dropped by the pricing sheet, listed because people are still on it. Optional: an older backend. */
  retired?: boolean;
  /** How many are on the plan now; null for a version of a plan. */
  people?: number | null;
}

/** One limit for one kind of account. */
export interface PlanLimitCell {
  version: string;
  /** The number in use now. */
  value: number;
  /** The number written in the code. */
  codeDefault: number;
  /** An admin set it. */
  changed: boolean;
  /** false: this version follows its plan for this limit - change it there. */
  own: boolean;
  /** While credits are on this plan has no such limit, only its credits; the number counts with them off. */
  noLimitOnCredits?: boolean;
}

export interface PlanLimitLine {
  /** RESUME_SAVES, JOB_EMAILS ... */
  key: string;
  label: string;
  group: "Recruiter" | "Hiring agent";
  /** "a month", "a day", "per role", or "" */
  per: string;
  min: number;
  max: number;
  /** Credits take this limit's place while they're on: it applies only with credits off. */
  paidInCredits?: boolean;
  cells: PlanLimitCell[];
}

export interface PlanLimitsView {
  versions: PlanLimitVersion[];
  limits: PlanLimitLine[];
  /** Features are paid in credits now (Admin → Credits). Optional: an older backend. */
  creditsOn?: boolean;
}

/** What removing a plan did: how many people were moved off it, and to which plan. */
export interface PlanRemoval {
  deleted: boolean;
  planKey: string;
  name?: string | null;
  moved?: number;
  movedTo?: string | null;
  movedToName?: string | null;
}

/** One service over the period (AI, EMBEDDING, SERPER, EXA, DEEPGRAM). */
export interface SpendService {
  service: string;
  label: string;
  /** What units counts: "searches", "texts", "seconds", "characters"; null for AI (tokens). */
  unit: string | null;
  calls: number;
  units: number;
  inTokens: number;
  outTokens: number;
  costUsd: number;
}

/** One day's cost by kind. AI includes embeddings; search is Serper and Exa; voice is Deepgram. */
export interface SpendDayLine {
  day: string;
  aiUsd: number;
  searchUsd: number;
  voiceUsd: number;
  totalUsd: number;
}

/** AI by what it was for: the model tier and the first line of its prompt. */
export interface SpendPurpose {
  item: string;
  /** In words: the part of the product, and what the AI did there. Null when nobody named it. */
  feature?: string | null;
  doing?: string | null;
  calls: number;
  inTokens: number;
  outTokens: number;
  costUsd: number;
}

/** One account's spend. userId null: spend with no account behind it (background work). */
export interface SpendUser {
  userId: string | null;
  email: string | null;
  username: string | null;
  plan: string | null;
  aiCalls: number;
  inTokens: number;
  outTokens: number;
  aiUsd: number;
  searchUsd: number;
  voiceUsd: number;
  searches: number;
  /** Mailboxes connected now, and a month of Nylas for them. */
  mailboxes: number;
  nylasUsdMonth: number;
  totalUsd: number;
}

export interface SpendPrices {
  aiInPerMillion: number;
  aiOutPerMillion: number;
  serperPerSearch: number;
  embeddingPerMillionTokens: number;
  deepgramSttPerMinute: number;
  deepgramTtsPerThousandChars: number;
  nylasPerMailboxMonth: number;
}

/** What the app spent (Spend page). Every figure is an estimate at the prices shown; the invoices are the bill. */
export interface SpendView {
  days: number;
  from: string;
  to: string;
  /** The first day anything was counted; null when nothing has been yet. */
  since: string | null;
  totals: {
    totalUsd: number;
    aiUsd: number;
    embeddingUsd: number;
    searchUsd: number;
    voiceUsd: number;
    aiCalls: number;
    inTokens: number;
    outTokens: number;
    searches: number;
  };
  services: SpendService[];
  /** Every day of the period, oldest first. */
  byDay: SpendDayLine[];
  /** The 25 costliest. */
  aiByPurpose: SpendPurpose[];
  /** The 50 costliest accounts. */
  byUser: SpendUser[];
  noAccount: SpendUser;
  /** How many accounts spent anything in the period. */
  accounts: number;
  nylas: { mailboxes: number; perMailboxMonth: number; monthUsd: number };
  /** "2026-12": the calendar month so far, without Nylas; the estimate adds a month of Nylas. */
  month: string;
  thisMonthUsd: number;
  monthEstimateUsd: number;
  prices: SpendPrices;
}

// ── calls ──────────────────────────────────────────────────────────────

const json = (body: unknown): RequestInit => ({ body: JSON.stringify(body) });

// ── notifications (Admin → Notifications) ──
export type NotificationFrequency = "DAILY" | "WEEKLY";
export type NotificationSetting = {
  type: string;
  inApp: boolean;
  email: boolean;
  everyHours: number;
  frequency: NotificationFrequency | null;
  hour: number;
  weekday: number;
  /** The profile reminder: how many days after signing up it goes on for (1 to 30). */
  stopAfterDays?: number | null;
  /** The daily tips: by email every this many days (in the app every day). */
  emailEveryDays?: number | null;
  audience: string[];
  /** A reminder's title and text in the admin's words; null for the platform's. */
  title?: string | null;
  body?: string | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
};
export type NotificationRow = {
  type: string;
  group: "CREDITS" | "HIRING" | "FEEDBACK" | "NEWS";
  label: string;
  description: string;
  scheduled: boolean;
  setting: NotificationSetting;
  custom: boolean;
  sentLastWeek: number;
  /** The reminders: their title and text can be the admin's own. */
  wordingEditable: boolean;
};
export type NotificationsView = { types: NotificationRow[]; audiences: string[] };

/** One email of the free trial's journey, with how many went and how many of those people then did it. */
export type TrialEmailRow = {
  step: string;
  label: string;
  when: string;
  /** What "did it" means: "searched", "chose a plan". */
  did: string;
  subject: string;
  sent: number;
  done: number;
};

/** One daily tip, with its subject for a made-up person and how many people it went to. */
export type DailyTipRow = {
  tip: string;
  label: string;
  subject: string;
  /** A feature they haven't used yet (these come first), or something useful about one they use. */
  feature: boolean;
  shown: number;
};

/** The welcome (key WELCOME) and the reminders to complete the profile, as they are sent. */
export type WelcomeMail = { key: string; subject: string; when: string };
export type NewPerson = {
  userId: string;
  email: string;
  joinedAt: string;
  welcomeAt: string | null;
  welcomeFailed: boolean;
  reminders: number;
  lastAt: string | null;
  state: "COMPLETE" | "NEXT" | "STOPPED" | "NO_CREDITS" | "OFF" | "SWITCHED_OFF";
  /** With NEXT. */
  nextAt: string | null;
};
export type WelcomeEmailsView = {
  welcomeOn: boolean;
  reminderOn: boolean;
  mails: WelcomeMail[];
  welcomed: number;
  reminded: number;
  /** Of the people reminded: their profile is complete now. */
  completed: number;
  people: NewPerson[];
};

/** A notification the admin wrote (Admin → Notifications → Your notifications). */
export type AnnouncementStatus = "DRAFT" | "SENDING" | "SENT" | "FAILED";
export type Announcement = {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  action: string | null;
  inApp: boolean;
  email: boolean;
  /** FREE, STARTER, GROWTH, AGENCY, TESTERS; empty for everyone. */
  audience: string[];
  /** Product news: the email has an off line and skips people who turned news emails off (their bell still gets it). */
  news: boolean;
  status: AnnouncementStatus;
  createdAt: string;
  createdBy: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
  sentAt: string | null;
  sentBy: string | null;
  inAppCount: number;
  emailCount: number;
  /** News only: left out of the email because they turned news emails off. */
  emailOffCount?: number;
  error: string | null;
};
export type AnnouncementDraft = Pick<Announcement, "title" | "body" | "link" | "action" | "inApp" | "email" | "audience" | "news">;

// ── the panel's own security ───────────────────────────────────────────

/** Someone signed in to this admin panel right now. */
export interface PanelSession {
  thisOne: boolean;
  signedInAt: string;
  lastUsedAt: string | null;
  endsAt: string;
  ip: string | null;
  userAgent: string | null;
}

/** ADMIN_SIGN_IN, ADMIN_SIGN_IN_FAILED (with wrong), ADMIN_SIGN_OUT_OTHERS, ADMIN_SECOND_STEP_ON or _OFF. */
export interface PanelEvent {
  at: string;
  what: string;
  wrong: "PASSWORD" | "CODE" | null;
  ip: string | null;
  userAgent: string | null;
}

export interface PanelSecurity {
  username: string;
  idleMinutes: number;
  mostHours: number;
  secondStepOn: boolean;
  /** false while the server's own setting has the second step off. */
  secondStepAsked: boolean;
  secondStepSince: string | null;
  wrongLastDay: number;
  sessions: PanelSession[];
  events: PanelEvent[];
}

const SECURITY = "/api/admin/security";

export const adminApi = {
  security: () => request<PanelSecurity>(SECURITY),
  signOutOthers: () => request<{ ended: number }>(`${SECURITY}/sign-out-others`, { method: "POST" }),
  startSecondStep: () => request<{ key: string; link: string }>(`${SECURITY}/second-step/start`, { method: "POST" }),
  confirmSecondStep: (code: string) =>
    request<{ ended: number }>(`${SECURITY}/second-step/confirm`, { method: "POST", ...json({ code }) }),
  endSecondStep: (code: string) => request<{ on: boolean }>(`${SECURITY}/second-step/off`, { method: "POST", ...json({ code }) }),

  notifications: () => request<NotificationsView>("/api/admin/notifications"),
  saveNotification: (type: string, s: NotificationSetting) =>
    request<NotificationSetting>(`/api/admin/notifications/${encodeURIComponent(type)}`, { method: "PUT", ...json(s) }),
  resetNotification: (type: string) =>
    request<NotificationSetting>(`/api/admin/notifications/${encodeURIComponent(type)}`, { method: "DELETE" }),
  trialEmails: () => request<TrialEmailRow[]>("/api/admin/trial-emails"),
  /** The email as it is sent: a whole HTML page. */
  trialEmailPreview: (step: string) => request<string>(`/api/admin/trial-emails/${encodeURIComponent(step)}/preview`),
  dailyTips: () => request<DailyTipRow[]>("/api/admin/daily-tips"),
  dailyTipPreview: (tip: string) => request<string>(`/api/admin/daily-tips/${encodeURIComponent(tip)}/preview`),
  welcomeEmails: () => request<WelcomeEmailsView>("/api/admin/welcome-emails"),
  welcomeEmailPreview: (key: string) => request<string>(`/api/admin/welcome-emails/${encodeURIComponent(key)}/preview`),
  /** Really sends it, to this one address. */
  sendWelcomeEmail: (key: string, to: string) =>
    request<{ to: string }>(`/api/admin/welcome-emails/${encodeURIComponent(key)}/send`, { method: "POST", ...json({ to }) }),
  announcements: () => request<Announcement[]>("/api/admin/announcements"),
  announcementRecipients: (audience: string[]) =>
    request<{ people: number; newsOff?: number }>(
      `/api/admin/announcements/recipients${audience.length ? `?${audience.map((a) => `audience=${encodeURIComponent(a)}`).join("&")}` : ""}`,
    ),
  createAnnouncement: (d: AnnouncementDraft) =>
    request<Announcement>("/api/admin/announcements", { method: "POST", ...json(d) }),
  updateAnnouncement: (id: string, d: AnnouncementDraft) =>
    request<Announcement>(`/api/admin/announcements/${encodeURIComponent(id)}`, { method: "PUT", ...json(d) }),
  sendAnnouncement: (id: string) =>
    request<Announcement>(`/api/admin/announcements/${encodeURIComponent(id)}/send`, { method: "POST" }),
  deleteAnnouncement: (id: string) =>
    request<{ deleted: boolean }>(`/api/admin/announcements/${encodeURIComponent(id)}`, { method: "DELETE" }),

  // plans
  plans: () => request<PlanView[]>("/api/admin/plans"),
  savePlan: (key: string, update: PlanUpdate) =>
    request<PlanView>(`/api/admin/plans/${key}`, { method: "PUT", ...json(update) }),
  setOnSale: (key: string, active: boolean) =>
    request<PlanView>(`/api/admin/plans/${key}/on-sale?active=${active}`, { method: "POST" }),
  /**
   * Makes India's monthly (and yearly, when it has a yearly price) Razorpay plans at the prices saved for India,
   * where it has none that charges exactly that, and saves their ids. Charges nobody.
   */
  makeRazorpayPlans: (key: string) =>
    request<PlanView>(`/api/admin/plans/${encodeURIComponent(key)}/razorpay-plans`, { method: "POST" }),
  /** The same for the US in dollars and Saudi Arabia in riyals, at exactly the prices saved. Charges nobody. */
  makeRazorpayPlansAbroad: (key: string) =>
    request<PlanView>(`/api/admin/plans/${encodeURIComponent(key)}/razorpay-plans/abroad`, { method: "POST" }),
  /** Makes the plan's monthly and yearly Stripe prices for the US and Saudi Arabia, where one is missing. Charges nobody. */
  makeStripePrices: (key: string) =>
    request<PlanView>(`/api/admin/plans/${encodeURIComponent(key)}/stripe-prices`, { method: "POST" }),
  /** Adds a plan (off sale). The server refuses a taken key or name, and a base that isn't a paid plan. */
  createPlan: (body: PlanCreate) => request<PlanView>("/api/admin/plans", { method: "POST", ...json(body) }),
  /**
   * Removes a plan: one an admin added (nobody has, had or paid for it, never on
   * sale), or a retired one nobody pays for. moveTo: where the people on it go
   * (Starter, Growth, Agency or a plan added on one of them).
   */
  deletePlan: (key: string, moveTo?: string) =>
    request<PlanRemoval>(
      `/api/admin/plans/${encodeURIComponent(key)}${moveTo ? `?moveTo=${encodeURIComponent(moveTo)}` : ""}`,
      { method: "DELETE" },
    ),

  // payments: switch Razorpay / Stripe on or off for new purchases
  paymentSettings: () => request<PaymentSettingsView>("/api/admin/payment-settings"),
  setPaymentSettings: (change: { razorpayOn?: boolean; razorpayAbroadOn?: boolean; stripeOn?: boolean }) =>
    request<PaymentSettingsView>("/api/admin/payment-settings", { method: "PUT", ...json(change) }),

  // features: open, test users only, or closed - applies within ten seconds, no deploy
  features: () => request<FeaturesView>("/api/admin/features"),
  setFeature: (key: string, stage: FeatureStage) =>
    request<FeaturesView>(`/api/admin/features/${encodeURIComponent(key)}`, { method: "PUT", ...json({ stage }) }),

  // plan limits: every plan's numbers, hiring agent included - applies within ten seconds, no deploy
  planLimits: () => request<PlanLimitsView>("/api/admin/plan-limits"),
  /** A number sets the limit; null puts it back to the code's. One bad number saves nothing. */
  setPlanLimits: (version: string, values: Record<string, number | null>) =>
    request<PlanLimitsView>(`/api/admin/plan-limits/${encodeURIComponent(version)}`, { method: "PUT", ...json({ values }) }),

  // spend: AI tokens, searches, interview voice and mailboxes - estimates at the prices shown
  spend: (days: number) => request<SpendView>(`/api/admin/spend?days=${days}`),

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
  /** Their last payment on the paid plan they have now (null when nothing was paid on it). */
  lastPayment: async (userId: string): Promise<LastPayment | null> => {
    const p = await request<LastPayment | { none: true }>(`/api/admin/subscriptions/${userId}/last-payment`);
    return "none" in p ? null : p;
  },
  /** Ends a paid plan now (Stripe or Razorpay); refund NONE, FULL, or PART with amount in cents / paise. */
  endPaidNow: (userId: string, body: { refund: "NONE" | "FULL" | "PART" | "UNUSED"; amount?: number | null; note?: string | null; late?: boolean }) =>
    request<EndPaidNowResult>(`/api/admin/subscriptions/${userId}/end-paid-now`, { method: "POST", ...json(body) }),
  /** Test user on (every limit at its highest, features in testing) or off (back to Free). */
  setTester: (userId: string, on: boolean) =>
    request<SubscriptionRow>(`/api/admin/subscriptions/${userId}/tester`, { method: "POST", ...json({ on }) }),
  /** What the December 2026 plan move did, or null before it has run (the server answers 404). */
  planMove: async (): Promise<PlanMoveRecord | null> => {
    const res = await apiClient("/api/admin/subscriptions/plan-move");
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`The server answered ${res.status}.`);
    return (await res.json()) as PlanMoveRecord;
  },

  // accounts
  registrations: (f: { days?: number; q?: string; verified?: boolean | null }) =>
    request<Registration[]>(`/api/admin/accounts/registrations${qs(f)}`),
  signIns: (f: { days?: number; userId?: string; q?: string }) =>
    request<SignInReport>(`/api/admin/accounts/sign-ins${qs(f)}`),
  overview: (userId: string) => request<AccountOverview>(`/api/admin/accounts/${userId}/overview`),
  platform: (days = 30) => request<Platform>(`/api/admin/accounts/platform?days=${days}`),

  // delete an account for good: preview first, then delete with their email typed
  deletionPreview: (userId: string) =>
    request<DeletionPreview>(`/api/admin/accounts/${encodeURIComponent(userId)}/deletion`),
  deleteAccount: (userId: string, confirmEmail: string) =>
    request<AccountDeleted>(`/api/admin/accounts/${encodeURIComponent(userId)}/delete`, {
      method: "POST",
      ...json({ confirmEmail }),
    }),

  // suspend / let back in (returns the new status)
  toggleStatus: (userId: string) =>
    request<{ status?: string } | null>(`/api/admin/hr/${userId}/toggle-status`, { method: "POST" }),

  // hiring agent
  agentSummary: (days = 30) => request<AgentSummary>(`/api/admin/agent/summary?days=${days}`),
  agentJobs: (f: { status?: string; owner?: string; q?: string }) =>
    request<JobRow[]>(`/api/admin/agent/jobs${qs(f)}`),
  agentJob: (jobId: string) => request<JobDetail>(`/api/admin/agent/jobs/${jobId}`),

  // AI interviews
  interviews: (f: { days: number; state?: string; by?: string; owner?: string; q?: string }) =>
    request<InterviewsView>(`/api/admin/interviews${qs(f)}`),
  interview: (id: string) => request<InterviewDetailView>(`/api/admin/interviews/${encodeURIComponent(id)}`),
};
