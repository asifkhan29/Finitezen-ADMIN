import { Search, X } from "lucide-react";

// 1. --- PRODUCTION COUNTRY CONFIGURATION ---
// Moved here from mock data because the backend relies on these exact 2-letter codes.
export type Country = "US" | "CA" | "IN" | "AE" | "SA" | "GB";

export const COUNTRY_FLAG: Record<Country, string> = {
  US: "🇺🇸",
  CA: "🇨🇦",
  IN: "🇮🇳",
  AE: "🇦🇪",
  SA: "🇸🇦",
  GB: "🇬🇧",
};

export const COUNTRY_NAME: Record<Country, string> = {
  US: "USA",
  CA: "Canada",
  IN: "India",
  AE: "UAE",
  SA: "Saudi Arabia",
  GB: "UK",
};
// ------------------------------------------

/** One number, with what it is above it. */
export function Stat({
  label,
  value,
  sub,
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: any;
}) {
  return (
    <div className="px-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="text-sm font-medium text-muted-foreground">{label}</div>
        {Icon && (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
            <Icon className="h-4 w-4" aria-hidden />
          </span>
        )}
      </div>
      <div className="mt-1 break-words text-2xl font-semibold tracking-[-0.03em] sm:text-[1.75rem] sm:leading-9">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

/** One thing about a person or a record: what it is, and its value. */
export function Fact({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="px-tile px-4 py-3 text-sm">
      <dt className="text-xs text-muted-foreground">{k}</dt>
      <dd className="mt-0.5 break-words font-medium">{v}</dd>
    </div>
  );
}

/** A card with a name. `sub` says what is in it, when the name alone doesn't. */
export function Section({
  title,
  sub,
  action,
  children,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="px-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-b px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{title}</h2>
          {sub && <p className="mt-0.5 text-[13px] text-muted-foreground">{sub}</p>}
        </div>
        {action && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-sm">{action}</div>}
      </div>
      {children}
    </section>
  );
}

export function Pill({ tone = "muted", children }: { tone?: "muted" | "ok" | "warn" | "bad" | "info"; children: React.ReactNode }) {
  const map = {
    muted: "bg-muted text-muted-foreground",
    ok: "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300",
    warn: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
    bad: "bg-rose-500/12 text-rose-800 dark:text-rose-300",
    info: "bg-violet-500/14 text-violet-800 dark:text-violet-200",
  }[tone];
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${map}`}>{children}</span>;
}

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative w-full sm:max-w-md">
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="min-h-11 w-full rounded-full border border-[color:var(--px-card-line)] bg-card pl-11 pr-10 text-sm shadow-[var(--px-card-shadow)] placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
      />
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label="Clear the search" className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
          <X className="h-4 w-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

/** The countries as choices for a <Choices label="Country">, with how many each holds. Countries with none are left out. */
export function countryChoices(codes: (string | null | undefined)[], all = "All") {
  const n: Record<string, number> = {};
  for (const c of codes) if (c) n[c] = (n[c] ?? 0) + 1;
  return [
    { value: "", label: all, n: codes.length },
    ...Object.keys(n)
      .sort((a, b) => n[b] - n[a])
      .map((c) => ({ value: c, label: `${flagOf(c)} ${countryName(c)}`, n: n[c] })),
  ];
}

const REGIONS = new Intl.DisplayNames(["en"], { type: "region" });

/** "France" for "FR", for any country in the world; the code itself when it is none. */
export function countryName(c: string): string {
  if (COUNTRY_NAME[c as Country]) return COUNTRY_NAME[c as Country];
  return /^[A-Z]{2}$/.test(c) ? REGIONS.of(c) ?? c : c;
}

/** A flag is its country's two letters, written in the letters flags are made of. */
const flagOf = (c: string) =>
  COUNTRY_FLAG[c as Country] ||
  (/^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map((l) => 0x1f1a5 + l.charCodeAt(0))) : "🌐");

/** Takes the 2-letter code, shows the flag and the name. */
export function CountryPill({ c }: { c?: Country | string | null }) {
  if (!c) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm">
      <span aria-hidden>{flagOf(c)}</span>
      <span>{countryName(c)}</span>
    </span>
  );
}

/** A person in a list: their initials, name and email. */
export function Person({ name, email, small }: { name?: string | null; email?: string | null; small?: boolean }) {
  const shown = name || email || "No name";
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span className={`px-avatar ${small ? "h-8 w-8 text-[11px]" : "h-10 w-10 text-xs"}`} aria-hidden>{initials(shown)}</span>
      <span className="min-w-0">
        <span className="block break-words font-semibold leading-snug">{shown}</span>
        {name && email && <span className="block break-words text-xs font-normal text-muted-foreground">{email}</span>}
      </span>
    </span>
  );
}

export const initials = (s: string) =>
  s.split("@")[0].split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

export function Th({ children, className = "", colSpan }: { children: React.ReactNode; className?: string; colSpan?: number }) {
  return <th colSpan={colSpan} className={`px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground ${className}`}>{children}</th>;
}

export function Td({ children, className = "", colSpan, title }: {
  children: React.ReactNode;
  className?: string;
  colSpan?: number;
  title?: string;
}) {
  return <td title={title} colSpan={colSpan} className={`px-4 py-3 align-top ${className}`}>{children}</td>;
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-[13px] font-medium text-foreground/85">{label}</span>
      <div className="mt-1.5">{children}</div>
    </label>
  );
}
