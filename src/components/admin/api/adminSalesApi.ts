import { apiClient } from "./apiClient";

/** The sales agent: who it writes to, what it wrote, what came of it (AdminSalesController). */

export type Mode = "OFF" | "ASK" | "AUTO";
export type LeadStatus =
  | "NEW" | "READY" | "WRITTEN" | "ANSWERED" | "INTERESTED" | "SIGNED_UP" | "TRIAL" | "PAID" | "NOT_NOW" | "NO" | "STOPPED" | "BOUNCED" | "SKIPPED" | "DONE";
export type LeadSource = "EXA" | "SERPER" | "APOLLO" | "OWN" | "ADMIN";
export type MailState = "WAITING" | "QUEUED" | "SENDING" | "SENT" | "FAILED" | "STOPPED" | "RECEIVED";
export type MailKind = "FIRST" | "FOLLOW_UP" | "ANSWER" | "OWN" | "CARE" | "THEIRS";
export type Channel = "EMAIL" | "LINKEDIN" | "WHATSAPP";
export type Job = "MORNING" | "RESEARCH" | "PEOPLE" | "WRITE" | "READ";

export type Funnel = {
  written: number;
  ripe: number;
  bounced: number;
  answered: number;
  interested: number;
  stopped: number;
  signedUp: number;
  trials: number;
  toppedUp: number;
  paid: number;
};

export type Note = {
  id: string;
  kind: "CHECKUP" | "RESEARCH" | "STRATEGY" | "WHY" | "FIX" | "PEOPLE" | "REPORT" | "REVIEW" | "ADMIN" | "TROUBLE";
  title: string;
  text?: string | null;
  lines?: string[] | null;
  forYou: boolean;
  at: string;
};

export type Day = { day: string; mails: number; answers: number };

export type Today = {
  mode: Mode;
  missing: string[];
  pausedUntil?: string | null;
  pausedWhy?: string | null;
  sentToday: number;
  cap: number;
  slowUntil?: string | null;
  goal: { perDay: number; today: number; last30: number; peoplePerPlan: number; measured: boolean; newPeoplePerDay: number; mailboxesNeeded: number };
  honest: string;
  checks: { place: string; level: "STOP" | "WARN" | "OK"; seen: string; done?: string | null; yours: boolean }[];
  last30: Funnel;
  days: Day[];
  asks: { answers: number; mails: number; linkedin: number; questions: number };
  notes: Note[];
  running: Job[];
  cost: { today: number; last30: number; aiCallsToday: number; limit: number; apolloThisMonth: number; apolloPerMonth: number; aiLeft?: number | null; freeLeft?: number | null; freeLimit?: number | null };
};

export type AiAccount = { baseUrl?: string | null; model?: string | null; keySet: boolean; inPrice: number; outPrice: number };

export type SalesSettings = {
  mode: Mode;
  goalPerDay: number;
  countries: string[];
  cities: string[];
  senderName?: string | null;
  senderRole?: string | null;
  postalAddress?: string | null;
  reportTo?: string | null;
  startPerDay: number;
  addPerWeek: number;
  maxPerDay: number;
  fromHour: number;
  toHour: number;
  saturdays: boolean;
  zone: string;
  followUpDays: number[];
  answerAlone: boolean;
  linkedin: boolean;
  linkedinPerDay: number;
  ai: AiAccount;
  backup: AiAccount;
  aiCallsPerDay: number;
  useExa: boolean;
  useSerper: boolean;
  searchesPerDay: number;
  /** Small recruitment agencies are looked for and written to as well. */
  agencies: boolean;
  /** Searches a day for agencies, on top of searchesPerDay. */
  agencySearchesPerDay: number;
  apolloSet: boolean;
  apolloPerMonth: number;
  checkerSet: boolean;
  checksPerDay: number;
  googleId?: string | null;
  googleSecretSet: boolean;
  mailbox?: string | null;
  mailboxSince?: string | null;
  mailboxLostAt?: string | null;
  hardCap: number;
};

type AiChange = { baseUrl?: string; model?: string; key?: string; inPrice?: number; outPrice?: number };
/** Only what is sent is changed. A key: "" takes it out, left out it stays. */
export type SettingsChange = Partial<
  Omit<SalesSettings, "ai" | "backup" | "apolloSet" | "checkerSet" | "googleSecretSet" | "mailbox" | "mailboxSince" | "mailboxLostAt" | "hardCap" | "zone">
> & { ai?: AiChange; backup?: AiChange; apolloKey?: string; checkerKey?: string; googleSecret?: string };

export type LeadRow = {
  id: string;
  name?: string | null;
  email?: string | null;
  emailState: "NONE" | "UNCHECKED" | "OK" | "RISKY" | "BAD";
  title?: string | null;
  company?: string | null;
  city?: string | null;
  country?: string | null;
  linkedin?: string | null;
  status: LeadStatus;
  note?: string | null;
  score: number;
  source?: LeadSource | null;
  foundIn?: string | null;
  messages: number;
  lastSentAt?: string | null;
  nextAt?: string | null;
  answeredAt?: string | null;
  strategy?: string | null;
  createdAt?: string | null;
  /** AGENCY: at a small recruitment agency. Empty or FREELANCER: recruits alone. */
  audience?: Audience | null;
  /** The agency's name, when it is known. */
  agency?: string | null;
};

export type Audience = "FREELANCER" | "AGENCY";

/** What is known of someone's agency: each value with the page it was read on. */
export type AgencyProfile = {
  name?: string | null;
  nameFrom?: string | null;
  website?: string | null;
  websiteFrom?: string | null;
  size?: string | null;
  sizeFrom?: string | null;
  sectors: string[];
  sectorsFrom?: string | null;
  role?: "OWNER" | "RECRUITER" | null;
  roleWord?: string | null;
  roleFrom?: string | null;
  suits: boolean;
  fit?: string | null;
};

export type Lead = Omit<LeadRow, "agency"> & {
  agency?: AgencyProfile | null;
  code: string;
  phone?: string | null;
  /** Their WhatsApp number, only once they agreed to WhatsApp. */
  whatsapp?: string | null;
  whatsappWhy?: string | null;
  whatsappInAt?: string | null;
  whatsappOutAt?: string | null;
  /** Days they opened the site through our link. */
  clicks?: number;
  clickedAt?: string | null;
  facts: { text: string; link?: string | null }[];
  agreed: boolean;
  byHand: boolean;
  scoreWhy?: string | null;
  emailNote?: string | null;
  signedUpAt?: string | null;
  trialAt?: string | null;
  trialEndsAt?: string | null;
  toppedUpAt?: string | null;
  paidAt?: string | null;
  userId?: string | null;
};

export type SalesMail = {
  id: string;
  leadId: string;
  channel: Channel;
  kind: MailKind;
  state: MailState;
  step: number;
  from?: string | null;
  to?: string | null;
  subject?: string | null;
  body?: string | null;
  sentText?: string | null;
  fact?: string | null;
  why?: string | null;
  problems?: string[] | null;
  editedBy?: string | null;
  sentAt?: string | null;
  error?: string | null;
  meaning?: "INTERESTED" | "QUESTION" | "NOT_NOW" | "NO" | "STOP" | "AWAY" | "WRONG_PERSON" | "BOUNCE" | "OTHER" | null;
  said?: string | null;
  needsYou: boolean;
  needsWhy?: string | null;
  /** The question of its own that this one waits for. */
  askId?: string | null;
  createdAt: string;
};

export type MailRow = {
  mail: SalesMail;
  name?: string | null;
  company?: string | null;
  city?: string | null;
  linkedin?: string | null;
  strategy?: string | null;
  /** As it arrives, with the signature and everything under it. */
  whole?: string | null;
};

export type Person = { lead: Lead; strategy?: string | null; mails: SalesMail[]; link: string; blocked: boolean; law?: string | null };
export type PersonChange = Partial<Pick<Lead, "name" | "title" | "company" | "city" | "country" | "email" | "linkedin" | "phone" | "agreed" | "byHand" | "status" | "note">> & {
  facts?: string[];
};
export type PeopleFilter = { status?: LeadStatus | ""; q?: string; source?: LeadSource | ""; has?: "" | "email" | "linkedin"; list?: string; strategyId?: string };
export type Paged<T> = { rows: T[]; total: number; page: number; size: number };

export type Imported = {
  rows: number;
  added: number;
  known: number;
  blocked: number;
  unreadable: number;
  columns: string[];
  sample: Record<string, string>[];
};

export type Talk = { theirs: MailRow; before: SalesMail[]; draft?: SalesMail | null; status?: LeadStatus | null; leadId: string };

/** Who may hear what you told it: everyone, one person, or nobody (it only thinks with it). */
export type Use = "EVERYONE" | "ONE" | "INSIDE";
export type Asked = {
  question: { id: string; question?: string | null; why?: string | null; use?: Use | null; answer?: string | null; answeredBy?: string | null; answeredAt?: string | null; askedAt: string };
  /** Who waits for it, or whom it was for. */
  people: { id: string; name: string }[];
};
export type Questions = { open: Asked[]; told: Asked[] };

export type Sure = "LOW" | "MEDIUM" | "HIGH";
export type Verdict = "EARLY" | "BETTER" | "SAME" | "WORSE";
/** So many of so many before a change and since. `need`: how many it takes before anything can be said. */
export type Result = { of: string; before: number; beforeAll: number; after: number; afterAll: number; need: number; verdict: Verdict };
export type Problem = {
  problem: {
    id: string;
    place: string;
    state: "OPEN" | "SOLVED" | "UNKNOWN";
    level?: "STOP" | "WARN" | "OK" | null;
    first?: string | null;
    seen?: string | null;
    doing?: string | null;
    yours: boolean;
    /** The newest is the last. `yours`: only the owner can change that. */
    whys: { at: string; why: string; sure: Sure; from?: string | null; or?: string | null; change?: string | null; yours: boolean; shows?: string | null }[];
    steps: { at: string; what: string; strategyId?: string | null }[];
    back: number;
    since: string;
    endedAt?: string | null;
    ended?: string | null;
  };
  /** One for each step; null where nothing can be counted. */
  results: (Result | null)[];
};
export type Raised = {
  topic: string;
  label: string;
  people: number;
  interested: number;
  signedUp: number;
  said: { leadId: string; name: string; words: string; meaning?: SalesMail["meaning"]; at: string }[];
};
export type Problems = { open: Problem[]; past: Problem[]; raised: { people: number; topics: Raised[] } };

export type StrategyState = "RUNNING" | "WORKING" | "PAUSED" | "FAILED";
export type Lever = "WHO" | "OPENING" | "OFFER" | "ASK" | "FORM";
export type Strategy = {
  id: string;
  name: string;
  idea?: string | null;
  lever: Lever;
  who?: string | null;
  opening?: string | null;
  offer?: string | null;
  ask?: string | null;
  form?: string | null;
  /** What would show that the idea is wrong, said before it is tried. */
  wrongIf?: string | null;
  /** It begins with a position they posted, so only people with such a post get it. */
  needsPost?: boolean;
  /** Written for people at small agencies; the others are for freelancers. */
  forAgencies?: boolean;
  searches: string[];
  basedOn: string[];
  madeBy?: string | null;
  state: StrategyState;
  learned?: string | null;
  createdAt?: string | null;
  endedAt?: string | null;
};
export type StrategyChange = Partial<Pick<Strategy, "name" | "idea" | "lever" | "who" | "opening" | "offer" | "ask" | "form" | "needsPost" | "forAgencies" | "searches" | "state">>;
export type Way = { strategy: Strategy; numbers?: Funnel | null; share?: number | null; example?: string | null };

export type PromptKey = "BRIEF" | "PEOPLE" | "FIRST_MAIL" | "FOLLOW_UP" | "ANSWER" | "AGENCY_PEOPLE" | "AGENCY_FIRST" | "LINKEDIN" | "CARE" | "THINK" | "WHY" | "REVIEW" | "RESEARCH";
export type Prompt = {
  key: PromptKey;
  label: string;
  what: string;
  text: string;
  start: string;
  changed: boolean;
  updatedBy?: string | null;
  updatedAt?: string | null;
  before: { text: string; by?: string | null; at?: string | null }[];
};
export type Tried = { name?: string; strategy?: string | null; subject?: string | null; body?: string | null; why?: string | null; problems: string[]; skip?: string | null };

export type Line = { name: string; numbers: Funnel };
export type Report = {
  days: number;
  all: Funnel;
  strategies: Line[];
  sources: Line[];
  cities: Line[];
  channels: Line[];
  byDay: Day[];
  aiCost: number;
  searchCost: number;
  aiCalls: number;
  searches: number;
  apollo: number;
  emails: number;
  weeks: Note[];
  honest: string;
};
export type Lesson = {
  id: string;
  points: { learned: string; doThis: string; link?: string | null; when?: string | null }[];
  searched: string[];
  pages: number;
  changed?: string | null;
};

/** Sales' own keys: never the keys themselves, only whether one rests and why. */
export type KeyView = { name: string; restsUntil?: string | null; why?: string | null };
export type SalesKeys = { serper: KeyView[]; exa: KeyView[]; siteSerper: boolean; siteExa: boolean; more: AiAccount[]; moreRests: KeyView[]; backupRest: KeyView; most: number };
export type AiAccountChange = { baseUrl?: string; model?: string; key?: string; inPrice?: number; outPrice?: number };
/** By place: null leaves a key as it is, "" takes it out. */
export type KeysChange = { serper?: (string | null)[]; exa?: (string | null)[]; more?: (AiAccountChange | null)[]; rested?: boolean };

/** A mailbox that writes: 0 is the first. Each has its own day's number, grown from its own first mail. */
export type MailboxRow = { slot: number; mailbox: string; connected: boolean; since?: string | null; lostAt?: string | null; sentToday: number; cap: number; firstSentAt?: string | null; restsUntil?: string | null; why?: string | null };

export type ScoreDay = { day: string; signups: number; purchases: number; visits: number; points: number; hit: boolean };
export type Rank = "BRONZE" | "SILVER" | "GOLD" | "PLATINUM" | "DIAMOND" | "MASTER" | "LEGEND";
/** The agent's scoreboard: only what the people it wrote to did. */
export type Score = {
  target: number; today: ScoreDay; yesterday: ScoreDay; week: ScoreDay[]; seasonPoints: number; rank: Rank; next?: Rank | null; toNext: number;
  streak: number; hitDays: number; best?: ScoreDay | null; reach: number; perSignup: number; measured: boolean;
  signupPoints: number; purchasePoints: number; visitPoints: number; raiseTarget: boolean;
};
export type TargetChange = Partial<{ signupTarget: number; signupPoints: number; purchasePoints: number; visitPoints: number; raiseTarget: boolean }>;

export type WhatsappProvider = "OFF" | "META" | "GUPSHUP" | "TWILIO";
export type WhatsappSettings = {
  provider: WhatsappProvider;
  metaUrl?: string | null;
  metaPhoneId?: string | null;
  metaTokenSet: boolean;
  metaHeader?: string | null;
  metaSecretSet: boolean;
  gupshupApp?: string | null;
  gupshupKeySet: boolean;
  gupshupNumber?: string | null;
  twilioSid?: string | null;
  twilioTokenSet: boolean;
  twilioNumber?: string | null;
  template?: string | null;
  language?: string | null;
  templateText?: string | null;
  perDay: number;
  hook?: string | null;
  agreed: number;
};
export type WhatsappChange = Partial<{
  provider: WhatsappProvider; metaUrl: string; metaPhoneId: string; metaToken: string; metaHeader: string; metaSecret: string;
  gupshupApp: string; gupshupKey: string; gupshupNumber: string; twilioSid: string; twilioToken: string; twilioNumber: string;
  template: string; language: string; templateText: string; perDay: number;
}>;

const BASE = "/api/admin/sales";

async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await apiClient(BASE + path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const got = await res.json().catch(() => null);
  if (res.status === 404 && path === "") throw new Error("The server is older than this page. Put the new server live, then try again.");
  if (!res.ok) throw new Error(String(got?.message || got?.error || `The server answered ${res.status}.`));
  return got as T;
}

/** "?status=READY&page=2", without what is empty. */
const query = (q: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== "") p.set(k, String(v));
  return p.size ? `?${p}` : "";
};
const id = encodeURIComponent;

export const adminSalesApi = {
  today: () => request<Today>(""),
  run: (job: Job) => request<{ started: boolean }>(`/run/${job}`, "POST"),

  settings: () => request<SalesSettings>("/settings"),
  save: (s: SettingsChange) => request<SalesSettings>("/settings", "PUT", s),
  testAi: (backup: boolean) => request<{ said: string }>(`/settings/test-ai?backup=${backup}`, "POST"),
  testAccount: (which: number) => request<{ said: string }>(`/settings/test-ai?which=${which}`, "POST"),
  keys: () => request<SalesKeys>("/settings/keys"),
  score: () => request<Score>("/score"),
  saveTarget: (t: TargetChange) => request<Score>("/settings/target", "PUT", t),
  saveKeys: (k: KeysChange) => request<SalesKeys>("/settings/keys", "PUT", k),
  whatsapp: () => request<WhatsappSettings>("/settings/whatsapp"),
  saveWhatsapp: (w: WhatsappChange) => request<WhatsappSettings>("/settings/whatsapp", "PUT", w),
  testWhatsapp: (to: string) => request<{ said: string }>("/settings/whatsapp/test", "POST", { to }),
  whatsappYes: (p: string, number: string, yes: boolean) => request<Person>(`/people/${id(p)}/whatsapp`, "POST", { number, yes }),
  connect: (slot = 0) => request<{ url: string }>("/mailbox/start", "POST", { origin: window.location.origin, slot }),
  mailboxes: () => request<MailboxRow[]>("/mailboxes"),
  connected: (code: string, state: string) => request<{ mailbox: string }>("/mailbox/finish", "POST", { code, state }),
  disconnect: (slot = 0) => request<SalesSettings>(`/mailbox/disconnect?slot=${slot}`, "POST"),

  people: (f: PeopleFilter, page: number) => request<Paged<LeadRow> & { byStatus: Record<string, number>; lists: string[] }>(`/people${query({ ...f, page })}`),
  person: (p: string) => request<Person>(`/people/${id(p)}`),
  addPerson: (p: PersonChange) => request<Person>("/people", "POST", p),
  changePerson: (p: string, c: PersonChange) => request<Person>(`/people/${id(p)}`, "PUT", c),
  blockPerson: (p: string) => request<Person>(`/people/${id(p)}/block`, "POST", {}),
  deletePerson: (p: string) => request<unknown>(`/people/${id(p)}`, "DELETE"),
  theySaid: (p: string, text: string) => request<Person>(`/people/${id(p)}/linkedin-reply`, "POST", { text }),
  bring: (b: { text: string; list: string; country: string; agreed: boolean; save: boolean; whatsapp?: boolean }) => request<Imported>("/people/import", "POST", b),

  mails: (f: { state?: MailState | ""; kind?: MailKind | ""; channel?: Channel | ""; q?: string }, page: number) =>
    request<Paged<MailRow> & { byState: Record<string, number> }>(`/mails${query({ ...f, page })}`),
  changeMail: (m: string, subject: string, body: string) => request<MailRow>(`/mails/${id(m)}`, "PUT", { subject, body }),
  sendMail: (m: string) => request<MailRow>(`/mails/${id(m)}/send`, "POST"),
  sendMails: (ids: string[]) => request<{ sent: number; left: string[] }>("/mails/send", "POST", { ids }),
  stopMail: (m: string) => request<MailRow>(`/mails/${id(m)}/stop`, "POST"),
  rewriteMail: (m: string, text: string) => request<MailRow>(`/mails/${id(m)}/rewrite`, "POST", { text }),
  sentByHand: (m: string) => request<MailRow>(`/mails/${id(m)}/sent`, "POST"),
  testMail: (m: string, to: string) => request<{ to: string }>(`/mails/${id(m)}/test`, "POST", { to }),
  own: (o: { ids?: string[]; all?: PeopleFilter; subject: string; body: string }) =>
    request<{ queued: number; left: string[]; days: number; off: boolean }>("/own", "POST", o),
  ownTest: (o: { ids?: string[]; all?: PeopleFilter; subject: string; body: string; to?: string }) =>
    request<{ subject: string; body: string; name: string }>("/own/test", "POST", o),

  talks: (waiting: boolean) => request<Talk[]>(`/talks?waiting=${waiting}`),
  answer: (m: string, text: string) => request<SalesMail>(`/talks/${id(m)}/answer`, "POST", { text }),
  done: (m: string) => request<unknown>(`/talks/${id(m)}/done`, "POST"),

  questions: () => request<Questions>("/questions"),
  answerQuestion: (q: string, text: string, use: Use) => request<Questions>(`/questions/${id(q)}/answer`, "POST", { text, use }),
  dropQuestion: (q: string) => request<Questions>(`/questions/${id(q)}/drop`, "POST"),
  tell: (q: string | null, text: string, use: Use) => request<Questions>(q ? `/told/${id(q)}` : "/told", q ? "PUT" : "POST", { text, use }),
  untell: (q: string) => request<Questions>(`/told/${id(q)}`, "DELETE"),

  problems: () => request<Problems>("/problems"),
  diary: (kinds: Note["kind"][], page: number) => request<Paged<Note>>(`/diary${query({ kind: kinds.join(","), page })}`),

  strategies: () => request<Way[]>("/strategies"),
  addStrategy: (s: StrategyChange) => request<Strategy>("/strategies", "POST", s),
  changeStrategy: (s: string, c: StrategyChange) => request<Strategy>(`/strategies/${id(s)}`, "PUT", c),
  think: () => request<Strategy>("/strategies/think", "POST"),

  prompts: () => request<Prompt[]>("/prompts"),
  savePrompt: (k: PromptKey, text: string) => request<Prompt>(`/prompts/${k}`, "PUT", { text }),
  restorePrompt: (k: PromptKey) => request<Prompt>(`/prompts/${k}/restore`, "POST"),
  tryPrompt: (k: PromptKey, text: string) => request<Tried>(`/prompts/${k}/try`, "POST", { text }),

  report: (days: string) => request<Report>(`/report?days=${days}`),
  lessons: () => request<Lesson[]>("/lessons"),
};

// ── the server's codes in words ────────────────────────────────────────

type Tone = "muted" | "ok" | "warn" | "bad" | "info";

export const LEAD_STATUS: Record<LeadStatus, { label: string; tone: Tone }> = {
  NEW: { label: "No address yet", tone: "muted" },
  READY: { label: "Ready", tone: "info" },
  WRITTEN: { label: "Written to", tone: "info" },
  ANSWERED: { label: "Answered", tone: "ok" },
  INTERESTED: { label: "Interested", tone: "ok" },
  SIGNED_UP: { label: "Signed up", tone: "ok" },
  TRIAL: { label: "On trial", tone: "ok" },
  PAID: { label: "Bought a plan", tone: "ok" },
  NOT_NOW: { label: "Not now", tone: "warn" },
  NO: { label: "Said no", tone: "muted" },
  STOPPED: { label: "Never write again", tone: "bad" },
  BOUNCED: { label: "Address is wrong", tone: "bad" },
  SKIPPED: { label: "Not a fit", tone: "muted" },
  DONE: { label: "No answer", tone: "muted" },
};
export const SOURCE: Record<LeadSource, string> = { EXA: "profiles (Exa)", SERPER: "Google", APOLLO: "Apollo", OWN: "your lists", ADMIN: "what you typed in" };
export const MAIL_KIND: Record<MailKind, string> = {
  FIRST: "First mail",
  FOLLOW_UP: "Follow-up",
  ANSWER: "Answer",
  OWN: "Your own mail",
  CARE: "Reminder or help",
  THEIRS: "They wrote",
};
export const MAIL_STATE: Record<MailState, { label: string; tone: Tone }> = {
  WAITING: { label: "Waits for you", tone: "warn" },
  QUEUED: { label: "Goes out soon", tone: "info" },
  SENDING: { label: "Being sent", tone: "info" },
  SENT: { label: "Sent", tone: "ok" },
  FAILED: { label: "Not sent", tone: "bad" },
  STOPPED: { label: "Stopped", tone: "muted" },
  RECEIVED: { label: "Received", tone: "ok" },
};
