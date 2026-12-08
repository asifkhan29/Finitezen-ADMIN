import { useEffect, useMemo, useState } from "react";
// 1. UPDATED IMPORT FROM react-router-dom
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { CountryFilter, CountryPill, Pill, SearchInput, Section, Th } from "@/components/admin/primitives";
import { adminLimitsApi, AdminUserLimitDto } from "@/components/admin/api/adminLimitsService";
import type { Country } from "@/mock/data";

// The server names plans "<Plan> HR" ("Free HR", "Freelancer Pro HR"...). "Normal HR" is Free too.
const TIERS = ["Free", "Freelancer Pro", "Freelancer Elite", "Agency Pro", "Agency Elite", "Company", "Test user"] as const;
const tierLabel = (r: string) => {
  const name = (r || "").replace(/ HR$/, "");
  return name === "Normal" || !name ? "Free" : name;
};
const tierTone = (r: string) => {
  const name = tierLabel(r);
  return name === "Free" ? "muted" : name === "Test user" ? "warn" : name.startsWith("Agency") || name === "Company" ? "info" : "ok";
};

function LimitCell({ used, cap }: { used: number; cap: number }) {
  const pct = Math.min(100, Math.round((used / Math.max(1, cap)) * 100));
  const remaining = Math.max(0, cap - used);
  
  return (
    <td className="px-4 py-3 min-w-[150px]">
      <div className="flex items-center justify-between gap-2">
        <span className="tabular-nums text-sm font-medium">
          {used.toLocaleString()} <span className="text-muted-foreground text-xs font-normal">/ {cap.toLocaleString()}</span>
        </span>
      </div>
      <div className="mt-1.5 h-1.5 rounded-full bg-muted overflow-hidden">
        <div 
          className={`h-full transition-all duration-500 ${pct > 90 ? "bg-red-500" : pct > 60 ? "bg-amber-500" : "bg-emerald-500"}`} 
          style={{ width: `${pct}%` }} 
        />
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-muted-foreground tabular-nums">
        <span>{pct}% used</span>
        <span>{remaining.toLocaleString()} left</span>
      </div>
    </td>
  );
}

export function LimitsPage() {
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("All");
  const [error, setError] = useState<string | null>(null);
  const [country, setCountry] = useState<Country | "All">("All");

  const [users, setUsers] = useState<AdminUserLimitDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchLimits = async () => {
      try {
        const data = await adminLimitsApi.getLimits();
        setUsers(data);
      } catch (err: any) {
        setError(err?.message || "Usage couldn't be loaded.");
      } finally {
        setIsLoading(false);
      }
    };
    fetchLimits();
  }, []);

  const filtered = useMemo(() => {
    const term = q.toLowerCase();
    return users.filter((u) => {
      const c = (u.country || "US") as Country;
      return (
        (roleFilter === "All" || tierLabel(u.role) === roleFilter) &&
        (country === "All" || c === country) &&
        ((u.email || "").toLowerCase().includes(term) || (u.name || "").toLowerCase().includes(term))
      );
    });
  }, [users, q, roleFilter, country]);

  if (isLoading) {
    return (
      <div className="h-[60vh] flex flex-col items-center justify-center text-muted-foreground gap-3">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <span className="text-sm">Loading usage…</span>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-in fade-in duration-700">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold">Usage</h1>
          <p className="text-sm text-muted-foreground">
            What each person has used today (interviews: this month) against their plan. Each plan's limits are on{" "}
            <Link to="/plans" className="text-primary hover:underline">Plans</Link>.
          </p>
          {error && <p className="mt-1 text-sm text-red-600 dark:text-red-400">{error}</p>}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <SearchInput value={q} onChange={setQ} placeholder="Search by email or name" />
          <CountryFilter value={country} onChange={setCountry} />
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
            className="rounded-md border bg-background px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="All">Every plan</option>
            {TIERS.map((t) => <option key={t} value={t}>{t === "Test user" ? "Test users" : t}</option>)}
          </select>
        </div>
      </div>

      <Section title={`People (${filtered.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground bg-muted/40">
              <tr>
                <Th>Person</Th>
                <Th>Country</Th>
                <Th>Plan</Th>
                <Th>Searches today</Th>
                <Th>Mailboxes</Th>
                <Th>Emails today</Th>
                <Th>Interviews this month</Th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map((u) => (
                <tr key={u.userId} className="hover:bg-muted/10 transition-colors">
                  <td className="px-4 py-3 align-top">
                    {/* 2. UPDATED LINK SYNTAX FOR REACT-ROUTER-DOM */}
                    <Link to={`/users/${u.userId}`} className="font-medium hover:underline text-primary truncate max-w-[150px] block">
                      {u.name || "Unknown"}
                    </Link>
                    <div className="text-[11px] text-muted-foreground truncate max-w-[150px]">{u.email}</div>
                  </td>
                  <td className="px-4 py-3 align-top"><CountryPill c={(u.country as Country) || "US"} /></td>
                  <td className="px-4 py-3 align-top">
                    <Pill tone={tierTone(u.role)}>{tierLabel(u.role)}</Pill>
                  </td>
                  <LimitCell used={u.searchesUsed} cap={u.searchesCap} />
                  <LimitCell used={u.grantsUsed} cap={u.grantsCap} />
                  <LimitCell used={u.emailsUsed} cap={u.emailsCap} />
                  <LimitCell used={u.interviewsUsed ?? 0} cap={u.interviewsMax ?? 0} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}