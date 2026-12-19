import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2, RefreshCw, X } from "lucide-react";
import { Pill } from "./primitives";
import { PLAN_LABEL, planCodeOf, SOURCE_LABEL } from "./api/adminApi";
import { Dropdown } from "@/components/admin/Dropdown";

/* Small shared pieces for the admin pages: loading, errors, dates, buttons,
   a confirm box and a dialog. Plain words everywhere. */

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
    <div className="flex h-[40vh] flex-col items-center justify-center gap-3 text-muted-foreground" role="status">
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-700 dark:text-red-300" role="alert">
      <AlertTriangle className="h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1">{message}</span>
      {onRetry && (
        <button onClick={onRetry} className="inline-flex items-center gap-1.5 rounded-md border border-current/30 px-2.5 py-1 text-xs font-medium hover:bg-red-500/10">
          <RefreshCw className="h-3.5 w-3.5" /> Try again
        </button>
      )}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="px-4 py-10 text-center text-sm text-muted-foreground">{children}</div>;
}

export function PageTitle({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold">{title}</h1>
        {sub && <p className="mt-0.5 text-sm text-muted-foreground">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

// ── words and numbers ──────────────────────────────────────────────────

/** "3 Dec 2026, 10:15" in the admin's own time. Server LocalDateTimes have no zone; they are shown as sent. */
export function fmtDate(v?: string | null, withTime = true) {
  if (!v) return "—";
  const d = new Date(v);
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

export function money(cents?: number | null, currency?: string | null) {
  if (cents === null || cents === undefined) return "—";
  const c = (currency || "usd").toUpperCase();
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: c }).format(cents / 100);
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

export function SourcePill({ source }: { source?: string | null }) {
  if (!source) return <span className="text-xs text-muted-foreground">—</span>;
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

export function Btn({
  tone = "default",
  busy,
  className = "",
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: BtnTone; busy?: boolean }) {
  const look =
    tone === "primary"
      ? "text-primary-foreground shadow-[var(--shadow-glow)] hover:opacity-95"
      : tone === "danger"
        ? "border border-red-500/40 text-red-700 hover:bg-red-500/10 dark:text-red-300"
        : "border hover:bg-muted";
  return (
    <button
      {...rest}
      disabled={busy || rest.disabled}
      style={tone === "primary" ? { background: "var(--gradient-brand)", ...(rest.style || {}) } : rest.style}
      className={`inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${look} ${className}`}
    >
      {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </button>
  );
}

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
      className={`inline-flex min-h-9 items-center justify-between gap-2 rounded-md border bg-background px-2.5 py-1.5 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:ring-2 data-[state=open]:ring-ring ${className}`}
    />
  );
}

export const inputCls =
  "w-full min-h-9 rounded-lg border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50";

/** A plain dialog: a title, the content, closes on Esc or the backdrop. */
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
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className={`max-h-[90vh] w-full overflow-y-auto rounded-2xl border bg-card p-5 shadow-2xl ${wide ? "max-w-2xl" : "max-w-md"}`}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="-m-1 rounded-md p-1 text-muted-foreground hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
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
  const node = msg ? (
    <div role="status" className="fixed bottom-4 left-1/2 z-[60] w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-lg border bg-card px-4 py-2.5 text-sm shadow-lg">
      {msg}
    </div>
  ) : null;
  return { show: setMsg, node };
}

/** A used/limit bar. Green, amber past 60%, red past 90%. */
export function UsageBar({ label, used, max, note }: { label: string; used: number; max: number; note?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {num(used)} / {max > 0 ? num(max) : "—"}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className={`h-full rounded-full ${pct > 90 ? "bg-red-500" : pct > 60 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${pct}%` }} />
      </div>
      {note && <div className="mt-0.5 text-xs text-muted-foreground">{note}</div>}
    </div>
  );
}

/** Simple horizontal bars for a {label: count} map, biggest first unless order is given. */
export function Bars({ data, order, empty = "Nothing yet." }: { data: Record<string, number>; order?: string[]; empty?: string }) {
  const entries = (order ? order.filter((k) => k in data).map((k) => [k, data[k]] as [string, number]) : Object.entries(data).sort((a, b) => b[1] - a[1]));
  const max = Math.max(1, ...entries.map(([, v]) => v));
  if (entries.length === 0 || entries.every(([, v]) => !v)) return <Empty>{empty}</Empty>;
  return (
    <ul className="space-y-2">
      {entries.map(([k, v]) => (
        <li key={k} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-2 text-xs">
          <span className="truncate text-muted-foreground" title={words(k)}>{words(k)}</span>
          <span className="h-2 overflow-hidden rounded-full bg-muted">
            <span className="block h-full rounded-full" style={{ width: `${(v / max) * 100}%`, background: "var(--gradient-brand)" }} />
          </span>
          <span className="w-10 text-right tabular-nums">{num(v)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Sign-ins (or anything) per day as small columns. */
export function DayColumns({ byDay }: { byDay: Record<string, number> }) {
  const days = Object.keys(byDay).sort();
  if (days.length === 0) return <Empty>No sign-ins in this period.</Empty>;
  const max = Math.max(1, ...days.map((d) => byDay[d]));
  return (
    <div>
      <div className="flex h-28 items-end gap-[2px]" aria-label="Per day">
        {days.map((d) => (
          <div key={d} className="group relative flex h-full min-w-0 flex-1 items-end" title={`${fmtDay(d)}: ${byDay[d]}`}>
            <div className="w-full rounded-t-sm" style={{ height: `${Math.max(2, (byDay[d] / max) * 100)}%`, background: "var(--gradient-brand)", opacity: byDay[d] ? 1 : 0.25 }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted-foreground">
        <span>{fmtDay(days[0])}</span>
        <span>{fmtDay(days[days.length - 1])}</span>
      </div>
    </div>
  );
}

export const DAYS_OPTIONS = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
];

// ── plain names for the server's codes ─────────────────────────────────

/** What each credit charge was for (CreditFeature in the backend). */
const FEATURE_NAME: Record<string, string> = {
  CV_SAVE: "CV saved",
  SUSPICIOUS_CV_CHECK: "Fraud check",
  LINKEDIN_CHECK: "LinkedIn check",
  AI_SEARCH: "AI search",
  ANIE_MESSAGE: "ANIE message",
  EMAIL_SEND: "Email sent",
  AUTOPILOT_EMAIL: "Autopilot email",
  AUTOPILOT_ROLE: "Autopilot role",
  AI_INTERVIEW_MINUTE: "AI interview",
  MAILBOX_MONTH: "Connected mailbox",
  AI_USAGE: "AI work",
};

/** Where credits came from (CreditLot.Source). */
const CREDIT_SOURCE_NAME: Record<string, string> = {
  FREE: "Free plan",
  PLAN: "Plan",
  BONUS: "Profile bonus",
  GIFT: "Given by us",
  TOPUP: "Top-up",
};

/** A credit line in words: "AI search", "Top-up", or the code made readable. */
export function featureName(code?: string | null) {
  if (!code) return "";
  return FEATURE_NAME[code] || CREDIT_SOURCE_NAME[code] || words(code);
}

/** A country code as its name ("IN" → "India"); unknown codes stay as they are. */
const COUNTRY_WORD: Record<string, string> = { IN: "India", US: "USA", SA: "Saudi Arabia", AE: "UAE", GB: "UK", CA: "Canada" };
export const countryName = (code?: string | null) => (code ? COUNTRY_WORD[code.toUpperCase()] || code : "");
