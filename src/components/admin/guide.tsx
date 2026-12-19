import { useEffect, useState } from "react";
import { ChevronDown, Info, Lightbulb } from "lucide-react";
import { useSearchParams } from "react-router-dom";

/*
 * Pieces that make the admin readable for someone who doesn't build websites:
 *
 * - PAGE_GUIDE and PageGuide: one plain sentence under every page's name
 *   saying what the page is for, and a few tips behind "How to use this page".
 * - Tabs and useTab: long pages split into a few tabs, so one thing shows at
 *   a time. The open tab is kept in the address (?tab=), so a refresh or a
 *   shared link opens the same tab.
 * - Explain: a long explanation folded behind "How this works".
 * - Tech and useTechDetails: ids and codes (Stripe and Razorpay ids, plan keys,
 *   IP addresses, payment ids) stay hidden until "Show technical details" is
 *   on, because most people never need them.
 */

// ── what each page is for ───────────────────────────────────────────────

export type Guide = { what: string; tips?: string[] };

/** By the page's address. "/users/" is one person's page. */
export const PAGE_GUIDE: Record<string, Guide> = {
  "/": {
    what: "Start here: what needs a look today, and the few numbers that matter.",
    tips: [
      "“Needs a look” lists only what someone should act on. When it says All clear, nothing is waiting.",
      "“More numbers” at the bottom opens everything else.",
    ],
  },
  "/users": {
    what: "Everyone with an account. Search for someone, then open them to see or change their account.",
    tips: ["Open a person to change their plan, give them credits, or suspend them."],
  },
  "/users/": {
    what: "One person's account: their plan, credits, what they've used and what they've done.",
    tips: [
      "Use the tabs to move between their plan, activity, mailboxes, feedback and sign-ins.",
      "Suspending stops them signing in and can be undone. Deleting removes their data for good.",
    ],
  },
  "/sign-ins": { what: "Every time someone signed in, newest first. Kept for 180 days." },
  "/support": {
    what: "Requests for help that people sent from the app.",
    tips: ["Mark a request resolved once you've helped, so the list shows only what's still waiting."],
  },
  "/feedback": { what: "Ratings and comments people left about the app." },
  "/notifications": {
    what: "What people are told in the app's bell and by email.",
    tips: [
      "“Send your own” writes a message to everyone, or only to the plans you pick.",
      "“Automatic ones” are the messages the app sends by itself. Choose whether each goes in the app, by email or both.",
    ],
  },
  "/plans": {
    what: "The plans people can buy: their names, prices, and whether each one is on sale.",
    tips: [
      "Paid plans are sold in India for now, through Razorpay. A plan needs a Razorpay plan for India's price before anyone can buy it.",
      "What each plan includes is set on Plan limits and Credits, not here.",
    ],
  },
  "/credits": {
    what: "How credits work: what each feature costs, what each plan and top-up gives, and whether each one makes money.",
    tips: [
      "Start with the Profit check tab. It turns red if anything is sold below what it costs us.",
      "A change here applies at once, for everyone.",
    ],
  },
  "/plan-limits": {
    what: "The caps each plan has on things credits don't pay for, like connected mailboxes, team sign-ins and CVs in one upload.",
    tips: ["A change applies within ten seconds, with no deploy. The numbers in the code are the defaults."],
  },
  "/subscriptions": {
    what: "Who is on which plan, how they got it, and when it ends.",
    tips: ["To change someone's plan, open them on Users."],
  },
  "/payments": {
    what: "Money taken and refunded, and whether Razorpay and Stripe can take new payments.",
    tips: ["If India can't buy a plan, the line under India says why, and what to fix first."],
  },
  "/spend": {
    what: "What it costs us to run the app: AI, searches, interview voice and mailboxes.",
    tips: [
      "The tabs show the cost day by day, what the AI was used for, and which accounts cost the most.",
      "These are estimates as the app runs. The providers' invoices are the real bill.",
    ],
  },
  "/agent": {
    what: "Hiring agent jobs on every account. You can read them here; only the account's owner runs, pauses or approves them.",
  },
  "/activity": { what: "CVs saved and emails sent, across every account." },
  "/nylas": { what: "Every connected mailbox, and whether it's still working." },
  "/limits": { what: "How much each person has used, against what their plan allows." },
  "/features": {
    what: "Open a feature to everyone, keep it for test users, or close it.",
    tips: ["A change applies within ten seconds, with no deploy."],
  },
};

export function guideFor(pathname: string): Guide | null {
  if (PAGE_GUIDE[pathname]) return PAGE_GUIDE[pathname];
  if (pathname.startsWith("/users/")) return PAGE_GUIDE["/users/"];
  if (pathname.startsWith("/agent/")) return { what: "One hiring agent job: its steps and the candidates it found." };
  return null;
}

/** The page's purpose in one line; its tips open on a click and stay open on that page. */
export function PageGuide({ pathname }: { pathname: string }) {
  const g = guideFor(pathname);
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  if (!g) return null;
  return (
    <div className="min-w-0" data-page-guide>
      <p className="flex items-start gap-1.5 text-[13px] leading-snug text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0">
          {g.what}
          {g.tips && g.tips.length > 0 && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              className="ml-1.5 inline-flex items-center gap-0.5 font-medium text-primary hover:underline"
            >
              {open ? "Hide tips" : "How to use this page"}
              <ChevronDown className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
            </button>
          )}
        </span>
      </p>
      {open && g.tips && (
        <ul className="mt-2 space-y-1 rounded-lg border bg-muted/40 px-3 py-2 text-[13px] text-foreground/90">
          {g.tips.map((t) => (
            <li key={t} className="flex items-start gap-1.5">
              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── tabs ────────────────────────────────────────────────────────────────

export type TabDef = {
  id: string;
  label: string;
  /** A count or a warning beside the label. */
  badge?: React.ReactNode;
  /** Shown red: something on this tab needs a look. */
  alert?: boolean;
};

/** The open tab, kept in the address as ?tab=. An unknown tab opens the first. */
export function useTab(ids: string[]): [string, (id: string) => void] {
  const [params, setParams] = useSearchParams();
  const asked = params.get("tab");
  const current = asked && ids.includes(asked) ? asked : ids[0];
  const set = (id: string) => {
    const next = new URLSearchParams(params);
    if (id === ids[0]) next.delete("tab");
    else next.set("tab", id);
    setParams(next, { replace: true });
  };
  return [current, set];
}

export function Tabs({ tabs, value, onChange }: { tabs: TabDef[]; value: string; onChange: (id: string) => void }) {
  const move = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    onChange(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  };
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <div role="tablist" className="inline-flex min-w-full gap-1 border-b sm:min-w-0" data-tabs>
        {tabs.map((t, i) => {
          const on = t.id === value;
          return (
            <button
              key={t.id}
              id={`tab-${t.id}`}
              role="tab"
              type="button"
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(t.id)}
              onKeyDown={(e) => move(e, i)}
              className={`relative -mb-px inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm transition ${
                on ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.label}
              {t.badge !== undefined && t.badge !== null && t.badge !== "" && (
                <span
                  className={`rounded-full px-1.5 py-px text-[11px] font-medium tabular-nums ${
                    t.alert ? "bg-red-500/15 text-red-700 dark:text-red-300" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {t.badge}
                </span>
              )}
              {t.alert && (t.badge === undefined || t.badge === null) && <span className="h-2 w-2 rounded-full bg-red-500" aria-label="needs a look" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── a long explanation, folded ──────────────────────────────────────────

export function Explain({ title = "How this works", children }: { title?: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-lg border bg-muted/30 px-3 py-2 text-[13px] text-muted-foreground">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 font-medium text-foreground/80 [&::-webkit-details-marker]:hidden">
        <Info className="h-3.5 w-3.5 text-primary" aria-hidden />
        {title}
        <ChevronDown className="ml-auto h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="mt-2 space-y-1.5 leading-relaxed">{children}</div>
    </details>
  );
}

// ── technical details ───────────────────────────────────────────────────

const TECH_KEY = "fz_admin_tech";

function applyTech(on: boolean) {
  document.documentElement.classList.toggle("show-tech", on);
}

/** "Show technical details": off by default, remembered on this browser. */
export function useTechDetails() {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(TECH_KEY) === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    applyTech(on);
    try {
      localStorage.setItem(TECH_KEY, on ? "1" : "0");
    } catch {
      /* private mode: kept for this visit only */
    }
  }, [on]);
  return { on, toggle: () => setOn((v) => !v) };
}

/** Shown only with "Show technical details" on (see styles.css: .tech). */
export function Tech({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <span className={`tech ${className}`}>{children}</span>;
}
