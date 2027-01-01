import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Inbox, Loader2, RefreshCw, X } from "lucide-react";
import { countryName as nameOfCountry, Pill } from "./primitives";
import { PLAN_LABEL, planCodeOf, SOURCE_LABEL } from "./api/adminApi";
import { Dropdown } from "@/components/admin/Dropdown";

/* Small shared pieces for the admin pages: loading, errors, dates, buttons,
   tables, a confirm box and a dialog. Plain words everywhere. Choices are
   strips (strip.tsx); the dropdown here is for long lists inside forms. */

// ── data loading ───────────────────────────────────────────────────────

export function useLoad<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const d = await load();
      if (mine === seq.current) setData(d);
    } catch (e: any) {
      if (mine === seq.current) setError(e?.message || "Something went wrong.");
    } finally {
      if (mine === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, error, loading, reload, setData };
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex h-[32vh] flex-col items-center justify-center gap-3 text-muted-foreground" role="status">
      <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="px-note px-note--bad flex flex-wrap items-center gap-3 px-4 py-3 text-sm" role="alert">
      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">{message}</span>
      {onRetry && (
        <button onClick={onRetry} className="px-btn px-btn--soft">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Try again
        </button>
      )}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center text-sm text-muted-foreground">
      <span className="px-tile grid h-11 w-11 place-items-center !rounded-full" aria-hidden>
        <Inbox className="h-5 w-5" />
      </span>
      <div>{children}</div>
    </div>
  );
}

/** Strips, a search box and a button above what they choose from. */
export function Toolbar({ children }: { children: React.ReactNode }) {
  return <div className="flex min-w-0 flex-col items-start gap-3" data-toolbar>{children}</div>;
}

// ── words and numbers ──────────────────────────────────────────────────

/** "3 Dec 2026, 10:15" in the admin's own time. Server LocalDateTimes have no zone; they are shown as sent. */
export function fmtDate(v?: string | null, withTime = true) {
  if (!v) return "—";
  // A day alone is that day here; read as UTC it would show as the day before in America.
  const d = new Date(/^\d{4}-\d\d-\d\d$/.test(v) ? `${v}T00:00` : v);
  if (isNaN(d.getTime())) return v;
  return d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

export const fmtDay = (v?: string | null) => fmtDate(v, false);

/** "in 5 days", "2 hours ago". */
export function fromNow(v?: string | null) {
  if (!v) return "";
  const t = new Date(v).getTime();
  if (isNaN(t)) return "";
  const diff = t - Date.now();
  const abs = Math.abs(diff);
  const units: [number, string][] = [
    [86400000 * 365, "year"],
    [86400000 * 30, "month"],
    [86400000, "day"],
    [3600000, "hour"],
    [60000, "minute"],
  ];
  for (const [ms, name] of units) {
    if (abs >= ms) {
      const n = Math.round(abs / ms);
      const w = `${n} ${name}${n === 1 ? "" : "s"}`;
      return diff > 0 ? `in ${w}` : `${w} ago`;
    }
  }
  return "just now";
}

export const num = (n?: number | null) => (n ?? 0).toLocaleString();

/** Dollars, with enough decimals that a cent-or-less cost still reads: $12.40, $0.084, $0.0012. */
export function usd(v?: number | null) {
  const x = v ?? 0;
  const a = Math.abs(x);
  if (a === 0) return "$0";
  if (a >= 1) return `$${x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (a < 0.000001) return "<$0.000001";
  const decimals = Math.min(6, Math.max(2, 1 - Math.floor(Math.log10(a))));
  return `$${x.toFixed(decimals)}`;
}

const compactFmt = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
/** 1.2M, 45K, 830. */
export const compact = (n?: number | null) => compactFmt.format(n ?? 0);

export function money(cents?: number | null, currency?: string | null) {
  if (cents === null || cents === undefined) return "—";
  const c = (currency || "usd").toUpperCase();
  try {
    // Rupees are grouped the Indian way: ₹1,00,000.00.
    return new Intl.NumberFormat(c === "INR" ? "en-IN" : "en-US", { style: "currency", currency: c }).format(cents / 100);
  } catch {
    return `${c} ${(cents / 100).toFixed(2)}`;
  }
}

/** "AWAITING_APPROVAL" → "Awaiting approval". */
export function words(v?: string | null) {
  if (!v) return "—";
  const s = v.replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Any spelling of a plan (today's key, the old key, the role) as its name today. */
export function PlanPill({ planKey, name }: { planKey?: string | null; name?: string | null }) {
  const key = planCodeOf(planKey || "FREE");
  // The name on the row, unless it's an old one ("Pro") or only the key again.
  const label = PLAN_LABEL[key] || (name && name.toUpperCase() !== key ? name : words(key));
  const tone = key === "FREE" ? "muted" : key === "TEST" ? "warn" : key.startsWith("AGENCY") || key === "COMPANY" ? "info" : "ok";
  return <Pill tone={tone}>{label}</Pill>;
}

/** How someone got their plan, inside a line of small text: "Paying by Razorpay". */
export const sourceName = (s: string) => (SOURCE_LABEL[s] || words(s)).replace(" · ", " by ");

export function SourcePill({ source, test }: { source?: string | null; test?: boolean }) {
  if (!source) return <span className="text-xs text-muted-foreground">—</span>;
  if (test) return <Pill tone="warn">{SOURCE_LABEL.RAZORPAY_TEST}</Pill>;
  const tone = source === "STRIPE" || source === "RAZORPAY" ? "ok" : source === "ADMIN_GRANT" ? "info" : source === "LAUNCH_OFFER" ? "warn" : "muted";
  return <Pill tone={tone}>{SOURCE_LABEL[source] || words(source)}</Pill>;
}

export function StatusDot({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span className={`h-2 w-2 rounded-full ${ok ? "bg-emerald-500" : "bg-red-500"}`} />
      {label}
    </span>
  );
}

// ── controls ───────────────────────────────────────────────────────────

type BtnTone = "default" | "primary" | "danger";

const BTN: Record<BtnTone, string> = { default: "px-btn--soft", primary: "px-btn--main", danger: "px-btn--danger" };

export function Btn({
  tone = "default",
  busy,
  className = "",
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: BtnTone; busy?: boolean }) {
  return (
    <button type="button" {...rest} disabled={busy || rest.disabled} className={`px-btn ${BTN[tone]} ${className}`}>
      {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

/** A dropdown, for long lists inside forms only. A choice between a few things is a strip (Choices, strip.tsx). */
export function Select({
  value,
  onChange,
  options,
  label,
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  label: string;
  className?: string;
}) {
  return (
    <Dropdown
      aria-label={label}
      value={value}
      onChange={onChange}
      options={options}
      className={`inline-flex min-h-10 items-center justify-between gap-2 rounded-xl border border-input bg-card px-3 py-1.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:ring-2 data-[state=open]:ring-ring ${className}`}
    />
  );
}

export const inputCls =
  "w-full min-h-10 rounded-xl border border-input bg-card px-3 py-2 text-sm placeholder:text-muted-foreground/80 focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50";

/**
 * A plain dialog: a title, the content, closes on Esc or the backdrop. It is
 * drawn on the page itself, not inside the card it was opened from, so no card
 * can cut it off.
 */
export function Dialog({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  useEffect(() => {
    // The page behind stays still, and the keyboard starts in the dialog and goes back where it was.
    const before = document.activeElement as HTMLElement | null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!box.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = prev;
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <div
      className="fixed inset-0 z-[60] grid place-items-end bg-[#120a24]/55 backdrop-blur-sm sm:place-items-center sm:p-4"
      onMouseDown={onClose}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className={`px-pop max-h-[92dvh] w-full overflow-y-auto rounded-t-[1.6rem] border border-[color:var(--px-card-line)] bg-card p-5 shadow-2xl outline-none sm:max-h-[90vh] sm:rounded-[1.6rem] sm:p-6 ${wide ? "sm:max-w-2xl" : "sm:max-w-md"}`}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold leading-snug">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-1.5 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** "Are you sure?" with the consequence spelled out. Runs the action and shows its error in place. */
export function Confirm({
  title,
  body,
  confirmLabel,
  danger,
  onConfirm,
  onClose,
}: {
  title: string;
  body: React.ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<unknown>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Dialog title={title} onClose={busy ? () => {} : onClose}>
      <div className="text-sm text-muted-foreground">{body}</div>
      {err && <div className="mt-3"><ErrorBox message={err} /></div>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
        <Btn
          tone={danger ? "danger" : "primary"}
          busy={busy}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              await onConfirm();
              onClose();
            } catch (e: any) {
              setErr(e?.message || "That didn't work.");
            } finally {
              setBusy(false);
            }
          }}
        >
          {confirmLabel}
        </Btn>
      </div>
    </Dialog>
  );
}

/** A short-lived message at the bottom of the screen. */
export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3500);
    return () => clearTimeout(t);
  }, [msg]);
  const node = msg
    ? createPortal(
        <div
          role="status"
          className="px-pop fixed inset-x-0 bottom-5 z-[70] mx-auto w-max max-w-[calc(100vw-2rem)] rounded-full border border-[color:var(--px-card-line)] bg-card px-5 py-3 text-sm font-medium shadow-xl"
        >
          {msg}
        </div>,
        document.body,
      )
    : null;
  return { show: setMsg, node };
}

/** A used/limit bar. Violet, amber past 60%, red past 90%. */
export function UsageBar({ label, used, max, note }: { label: string; used: number; max: number; note?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {max > 0 ? `${num(used)} of ${num(max)}` : num(used)}
        </span>
      </div>
      <span className="px-meter mt-1.5">
        <span className={pct > 90 ? "!bg-rose-500" : pct > 60 ? "!bg-amber-500" : ""} style={{ width: `${pct}%` }} />
      </span>
      {note && <div className="mt-1 text-xs text-muted-foreground">{note}</div>}
    </div>
  );
}

/** Simple horizontal bars for a {label: count} map, biggest first unless order is given. */
export function Bars({
  data,
  order,
  name = words,
  empty = "Nothing yet.",
}: {
  data: Record<string, number>;
  order?: string[];
  /** The code as people read it. */
  name?: (code: string) => string;
  empty?: string;
}) {
  const entries = order
    ? order.filter((k) => k in data).map((k) => [k, data[k]] as [string, number])
    : Object.entries(data).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...entries.map(([, v]) => v));
  if (entries.length === 0 || entries.every(([, v]) => !v)) return <Empty>{empty}</Empty>;
  return (
    <ul className="space-y-1">
      {entries.map(([k, v]) => (
        <li key={k} className="px-row -mx-2 grid grid-cols-[minmax(0,8.5rem)_1fr_auto] items-center gap-3 rounded-lg px-2 py-1.5 text-sm sm:grid-cols-[minmax(0,13rem)_1fr_auto]">
          <span className="break-words leading-snug">{name(k)}</span>
          <span className="px-meter !h-2.5">
            <span style={{ width: `${(v / max) * 100}%` }} />
          </span>
          <span className="min-w-10 text-right font-semibold tabular-nums">{num(v)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Sign-ins (or anything) per day as columns. Point at a day, or move along with the arrow keys, to read it. */
export function DayColumns({ byDay, what = "sign-ins" }: { byDay: Record<string, number>; what?: string }) {
  return <Columns data={byDay} what={what} name={fmtDay} one="day" />;
}

const clock = (hour: string) => `${hour}:00`;

/** The 24 hours of the day, midnight first, as columns. */
export function HourColumns({ hours, what }: { hours: number[]; what: string }) {
  return <Columns data={Object.fromEntries(hours.map((n, h) => [String(h).padStart(2, "0"), n]))} what={what} name={clock} one="hour" at="at" />;
}

function Columns({
  data: byDay,
  what,
  name,
  one,
  at: on = "on",
}: {
  data: Record<string, number>;
  what: string;
  /** The column's key as people read it. */
  name: (key: string) => string;
  one: "day" | "hour";
  at?: "on" | "at";
}) {
  const [at, setAt] = useState<number | null>(null);
  const days = Object.keys(byDay).sort();
  if (days.length === 0) return <Empty>No {what} in this period.</Empty>;
  const max = Math.max(1, ...days.map((d) => byDay[d]));
  const total = days.reduce((n, d) => n + byDay[d], 0);
  const best = days.reduce((a, d) => (byDay[d] > byDay[a] ? d : a), days[0]);
  const day = at === null ? null : days[Math.min(at, days.length - 1)];
  const count = (n: number) => `${num(n)} ${n === 1 ? what.replace(/s$/, "") : what}`;
  return (
    <div data-day-columns>
      <p className="mb-3 min-h-5 text-sm" aria-live="polite">
        {day ? (
          <><b className="font-semibold">{count(byDay[day])}</b> <span className="text-muted-foreground">{on} {name(day)}</span></>
        ) : (
          <span className="text-muted-foreground">
            <b className="font-semibold text-foreground">{count(total)}</b> in all{total > 0 && <>. The most in one {one}: {num(byDay[best])}, {on} {name(best)}</>}.
          </span>
        )}
      </p>
      <div
        className="flex h-44 items-stretch gap-[2px] rounded-lg border-b border-border focus-visible:outline-offset-4"
        role="img"
        aria-label={`${count(total)} from ${name(days[0])} to ${name(days[days.length - 1])}. Use the arrow keys to read each ${one}.`}
        tabIndex={0}
        onPointerLeave={() => setAt(null)}
        onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          e.preventDefault();
          setAt((n) => Math.max(0, Math.min(days.length - 1, n === null ? days.length - 1 : n + (e.key === "ArrowRight" ? 1 : -1))));
        }}
      >
        {days.map((d, i) => (
          <div key={d} className="flex min-w-0 flex-1 items-end justify-center" onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}>
            <div
              className="w-full max-w-6 rounded-t transition-opacity"
              style={{
                height: `${Math.max(1.5, (byDay[d] / max) * 100)}%`,
                background: "var(--px-bar)",
                opacity: !byDay[d] ? 0.25 : at === null || at === i ? 1 : 0.45,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-muted-foreground">
        <span>{name(days[0])}</span>
        <span>{name(days[days.length - 1])}</span>
      </div>
    </div>
  );
}

/** The periods to choose from, for a <Choices label="Show">. */
export const DAYS_OPTIONS = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
];

// ── tables ─────────────────────────────────────────────────────────────

export type Col<T> = {
  label: string;
  cell: (row: T) => React.ReactNode;
  /** Numbers: on the right, digits lined up. */
  right?: boolean;
  /** The name of the row. On a phone it leads the card, without its label. */
  lead?: boolean;
  /** Ids and codes: only with "Technical details" on. */
  tech?: boolean;
  className?: string;
};

/**
 * Every list in the admin. A table where there is room for one; otherwise each
 * row is a card with the column's name beside each value, so nothing is cut
 * off and nothing scrolls sideways. Long lists open 25 rows at a time.
 */
export function DataTable<T>({
  cols,
  rows,
  keyOf,
  onOpen,
  empty = "Nothing here yet.",
  rowProps,
  step = 25,
  what = "rows",
}: {
  cols: Col<T>[];
  rows: T[];
  keyOf: (row: T, i: number) => string;
  /** A press anywhere on the row. The row's name is a link too, for the keyboard. */
  onOpen?: (row: T) => void;
  empty?: React.ReactNode;
  rowProps?: (row: T) => Record<string, unknown>;
  step?: number;
  /** What the rows are, for "Showing 25 of 310 people". */
  what?: string;
}) {
  const [shown, setShown] = useState(step);
  if (rows.length === 0) return <Empty>{empty}</Empty>;
  const some = rows.slice(0, shown);
  return (
    <>
      <div className="px-tablebox overflow-x-auto">
        <table className="px-table">
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c.label} scope="col" data-right={c.right || undefined} className={c.tech ? "tech" : undefined}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {some.map((row, i) => (
              <tr
                key={keyOf(row, i)}
                {...rowProps?.(row)}
                className={`px-row ${onOpen ? "cursor-pointer" : ""}`}
                onClick={
                  onOpen &&
                  ((e) => {
                    const t = e.target as HTMLElement;
                    if (t.closest("a, button, input, label, summary") || window.getSelection()?.toString()) return;
                    onOpen(row);
                  })
                }
              >
                {cols.map((c) => (
                  <td
                    key={c.label}
                    data-label={c.label}
                    data-lead={c.lead || undefined}
                    data-right={c.right || undefined}
                    className={`${c.right ? "tabular-nums" : ""} ${c.tech ? "tech" : ""} ${c.className ?? ""}`}
                  >
                    {/* one box, so a phone can put the label on its left */}
                    <div className="min-w-0">{c.cell(row)}</div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > step && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground sm:px-5">
          <span>Showing {num(some.length)} of {num(rows.length)} {what}</span>
          {rows.length > some.length && <Btn onClick={() => setShown((n) => n + step)}>Show {num(Math.min(step, rows.length - some.length))} more</Btn>}
        </div>
      )}
    </>
  );
}

// ── plain names for the server's codes ─────────────────────────────────

/** What each credit charge was for (CreditFeature in the backend). */
const FEATURE_NAME: Record<string, string> = {
  CV_SAVE: "CV saved",
  SUSPICIOUS_CV_CHECK: "CV checked for fake claims",
  LINKEDIN_CHECK: "LinkedIn found and checked",
  AI_SEARCH: "Search in their CVs",
  QUICK_SCAN: "Quick resume scan",
  GLOBAL_SEARCH_15: "Web search, 15 people",
  GLOBAL_SEARCH_30: "Web search, 30 people",
  GLOBAL_SEARCH_50: "Web search, 50 people",
  GLOBAL_SEARCH_100: "Web search, 100 people",
  GLOBAL_SEARCH_200: "Web search, 200 people",
  GLOBAL_SEARCH_500: "Web search, 500 people",
  GLOBAL_SEARCH_1000: "Web search, 1,000 people",
  ANIE_MESSAGE: "Message to ANIE",
  EMAIL_SEND: "Email sent",
  AUTOPILOT_EMAIL: "Email sent by Autopilot",
  AUTOPILOT_ROLE: "Autopilot role started",
  AI_INTERVIEW_MINUTE: "AI interview",
  MAILBOX_MONTH: "Connected mailbox (before it was included)",
  AI_USAGE: "AI help",
};

/** Where credits came from (CreditLot.Source). */
const CREDIT_SOURCE_NAME: Record<string, string> = {
  FREE: "Free plan",
  PLAN: "Plan",
  BONUS: "Profile bonus",
  GIFT: "Given by us",
  TOPUP: "Top-up",
};

/** A credit line in words: "Search in their CVs", "Top-up", or the code made readable. */
export function featureName(code?: string | null) {
  if (!code) return "";
  return FEATURE_NAME[code] || CREDIT_SOURCE_NAME[code] || words(code);
}

/** A hiring job's state, short enough for a strip. */
const JOB_STATUS_NAME: Record<string, string> = { AWAITING_APPROVAL: "Needs approval", PENDING: "Not started", COMPLETED: "Done" };
export const jobStatusName = (s?: string | null) => (s && JOB_STATUS_NAME[s]) || words(s);

/** A country code as its name ("IN" → "India"); unknown codes stay as they are. */
export const countryName = (code?: string | null) => (code ? nameOfCountry(code.toUpperCase()) : "");
