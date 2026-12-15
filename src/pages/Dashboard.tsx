import { useState } from "react";
import { Link } from "react-router-dom";
import { Activity, Bot, DollarSign, Inbox, LifeBuoy, Mail, Sparkles, Star, UserPlus, Users } from "lucide-react";
import { Section, Stat } from "@/components/admin/primitives";
import { adminDashboardApi, DashboardMetricsResponse } from "@/components/admin/api/adminDashboardService";
import { adminApi } from "@/components/admin/api/adminApi";
import { Bars, DAYS_OPTIONS, DayColumns, ErrorBox, Loading, num, Select, useLoad } from "@/components/admin/kit";

type Metrics = DashboardMetricsResponse & {
  freelancerUsers?: number;
  teamUsers?: number;
  /** People per plan key (FREE, FREELANCER_PRO, ... TEST). Older servers don't send it. */
  usersByPlan?: Record<string, number>;
};

/** The pricing sheet's plans always; test users and the retired plans only when someone is on them. */
const PLAN_BARS: { key: string; label: string; dot: string; always?: boolean }[] = [
  { key: "TEST", label: "Test users", dot: "bg-amber-500" },
  { key: "COMPANY", label: "Company (retired)", dot: "bg-rose-500" },
  { key: "AGENCY_ELITE", label: "Agency Elite (retired)", dot: "bg-fuchsia-500" },
  { key: "LITE", label: "Lite (retired)", dot: "bg-teal-500" },
  { key: "AGENCY_PRO", label: "Agency", dot: "bg-violet-500", always: true },
  { key: "FREELANCER_ELITE", label: "Growth", dot: "bg-emerald-500", always: true },
  { key: "FREELANCER_PRO", label: "Starter", dot: "bg-sky-500", always: true },
  { key: "FREE", label: "Free", dot: "bg-slate-400", always: true },
];

export function Dashboard() {
  const [days, setDays] = useState("30");
  const metrics = useLoad<Metrics>(() => adminDashboardApi.getMetrics(), []);
  const platform = useLoad(() => adminApi.platform(Number(days)), [days]);
  const m = metrics.data;
  const p = platform.data;

  const byPlan = m?.usersByPlan;
  const plans = !m
    ? []
    : byPlan
      ? PLAN_BARS.map((b) => ({ label: b.label, count: byPlan[b.key] ?? 0, dot: b.dot, always: b.always })).filter((r) => r.always || r.count > 0)
      : [
          // An older server: its four counts, under today's names (Team became Agency Elite, and so on).
          { label: "Agency Elite", count: m.teamUsers ?? 0, dot: "bg-fuchsia-500" },
          { label: "Agency", count: m.eliteUsers, dot: "bg-violet-500" },
          { label: "Growth", count: m.proUsers, dot: "bg-emerald-500" },
          { label: "Starter", count: m.freelancerUsers ?? 0, dot: "bg-sky-500" },
          { label: "Free", count: m.normalUsers, dot: "bg-slate-400" },
        ];
  const total = Math.max(1, m?.totalUsers || 0);

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-2xl border p-6 text-primary-foreground shadow-[var(--shadow-card)]" style={{ background: "var(--gradient-brand)" }}>
        <div className="pointer-events-none absolute inset-0 opacity-30 [background:radial-gradient(40%_60%_at_80%_20%,white,transparent_60%)]" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium backdrop-blur">
              <Sparkles className="h-3 w-3" /> Welcome back
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">Finitezen at a glance</h1>
            <p className="mt-1 text-sm opacity-90">People, plans, usage and money — live from the server.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/users" className="rounded-lg bg-white/15 px-3 py-2 text-xs font-medium backdrop-blur transition hover:bg-white/25">Find a user</Link>
            <Link to="/plans" className="rounded-lg bg-white px-3 py-2 text-xs font-medium text-slate-900 transition hover:bg-white/90">Plans</Link>
          </div>
        </div>
      </div>

      {metrics.error && <ErrorBox message={metrics.error} onRetry={metrics.reload} />}
      {metrics.loading && !m ? (
        <Loading label="Loading the numbers…" />
      ) : m ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat tone="brand" icon={Users} label="Accounts" value={num(m.totalUsers)} sub={p ? `${num(p.accounts.new)} new in ${p.days} days` : undefined} />
            <Stat icon={Inbox} label="Resumes saved" value={num(m.totalResumes)} sub={`${num(m.byMail)} from email · ${num(m.byBulk)} uploaded`} />
            <Stat icon={Mail} label="Emails sent" value={num(m.emailsSent)} sub={`${m.activeGrants} of ${m.totalGrants} mailboxes connected`} />
            <Stat icon={DollarSign} label="Revenue" value={`$${(m.totalRevenue || 0).toFixed(2)}`} sub={`${num(m.transactionCount)} payments`} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Section title="People on each plan" action={<Link to="/subscriptions" className="text-[11px] text-primary hover:underline">Subscriptions</Link>}>
              <div className="space-y-4 p-5">
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                  {plans.map((r) => (
                    <div key={r.label} className={`h-full ${r.dot}`} style={{ width: `${(r.count / total) * 100}%` }} />
                  ))}
                </div>
                {plans.map((r) => (
                  <div key={r.label} className="flex items-center justify-between text-sm">
                    <span className="inline-flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${r.dot}`} /> {r.label}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {num(r.count)} <span className="text-xs">· {Math.round((r.count / total) * 100)}%</span>
                    </span>
                  </div>
                ))}
              </div>
            </Section>

            <Section title="Recent activity" action={<span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Activity className="h-3.5 w-3.5" /> latest</span>}>
              <ol className="max-h-80 divide-y overflow-y-auto">
                {m.recentActivity.length === 0 ? (
                  <div className="p-6 text-center text-sm text-muted-foreground">Nothing recent.</div>
                ) : (
                  m.recentActivity.map((a, i) => (
                    <li key={i} className="flex items-start gap-3 px-4 py-3 text-sm">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: "var(--gradient-brand)" }} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate"><span className="font-medium">{a.who}</span> <span className="text-muted-foreground">— {a.action}</span></div>
                        <div className="text-[11px] tabular-nums text-muted-foreground">{a.ts}</div>
                      </div>
                    </li>
                  ))
                )}
              </ol>
            </Section>

            <PlatformCard p={p} days={days} setDays={setDays} error={platform.error} retry={platform.reload} loading={platform.loading} />
          </div>

          {p && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <Section title={`Sign-ins per day (last ${p.days} days)`} action={<Link to="/sign-ins" className="text-[11px] text-primary hover:underline">All sign-ins</Link>}>
                  <div className="p-4"><DayColumns byDay={p.activeUsers.byDay} /></div>
                </Section>
              </div>
              <Section title="Where accounts are">
                <div className="p-4"><Bars data={p.accounts.byCountry} empty="No accounts yet." /></div>
              </Section>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}

function PlatformCard({
  p, days, setDays, error, retry, loading,
}: {
  p: Awaited<ReturnType<typeof adminApi.platform>> | null;
  days: string;
  setDays: (v: string) => void;
  error: string | null;
  retry: () => void;
  loading: boolean;
}) {
  return (
    <Section title="In this period" action={<Select label="Period" value={days} onChange={setDays} options={DAYS_OPTIONS} />}>
      {error ? (
        <div className="p-4"><ErrorBox message={error} onRetry={retry} /></div>
      ) : loading && !p ? (
        <Loading label="Loading…" />
      ) : p ? (
        <dl className="grid grid-cols-2 gap-3 p-4 text-sm">
          <Item icon={Users} k="Used it today" v={num(p.activeUsers.today)} />
          <Item icon={Users} k="Used it this week" v={num(p.activeUsers.last7Days)} />
          <Item icon={UserPlus} k="New accounts" v={num(p.accounts.new)} />
          <Item icon={Inbox} k="Searches" v={num(p.searches)} />
          <Item icon={Bot} k="Hiring jobs running" v={num(p.agent?.jobsLive)} />
          <Item icon={Sparkles} k="ANIE chats" v={num(p.anie?.conversationsActive)} />
          <Item icon={Star} k="Feedback" v={p.feedback.rated ? `${(p.feedback.averageRating ?? 0).toFixed(1)} ★ (${p.feedback.rated})` : num(p.feedback.count)} />
          <Item icon={LifeBuoy} k="Support waiting" v={p.support ? <Link to="/support" className="hover:underline">{num(p.support.waiting)}</Link> : "—"} />
          <Item icon={Mail} k="Interview campaigns" v={num(p.interviews.campaignsCreated)} />
        </dl>
      ) : null}
    </Section>
  );
}

function Item({ icon: Icon, k, v }: { icon: any; k: string; v: React.ReactNode }) {
  return (
    <div className="rounded-lg border bg-muted/30 p-3">
      <dt className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><Icon className="h-3.5 w-3.5" /> {k}</dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums">{v}</dd>
    </div>
  );
}
