import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, BadgeCheck, Bot, CheckCircle2, ChevronDown, Inbox, LifeBuoy, Mail, Sparkles, Star, UserPlus, Users, Wallet } from "lucide-react";
import { COUNTRY_NAME, Section, Stat } from "@/components/admin/primitives";
import { adminDashboardApi, DashboardMetricsResponse } from "@/components/admin/api/adminDashboardService";
import { adminApi, PaymentSettingsView, Platform } from "@/components/admin/api/adminApi";
import { adminCreditsApi, CreditsOverview } from "@/components/admin/api/adminCreditsApi";
import { Bars, DAYS_OPTIONS, DayColumns, ErrorBox, fromNow, Loading, num, Select, useLoad } from "@/components/admin/kit";

type Metrics = DashboardMetricsResponse & {
  freelancerUsers?: number;
  teamUsers?: number;
  /** People per plan key (FREE, FREELANCER_PRO, ... TEST). Older servers don't send it. */
  usersByPlan?: Record<string, number>;
};

/** The pricing sheet's plans always; test users and the retired plans only when someone is on them. */
const PLAN_BARS: { key: string; label: string; dot: string; always?: boolean; paid?: boolean }[] = [
  { key: "AGENCY_PRO", label: "Agency", dot: "bg-violet-500", always: true, paid: true },
  { key: "FREELANCER_ELITE", label: "Growth", dot: "bg-emerald-500", always: true, paid: true },
  { key: "FREELANCER_PRO", label: "Starter", dot: "bg-sky-500", always: true, paid: true },
  { key: "COMPANY", label: "Company (old plan)", dot: "bg-rose-500", paid: true },
  { key: "AGENCY_ELITE", label: "Agency Elite (old plan)", dot: "bg-fuchsia-500", paid: true },
  { key: "LITE", label: "Lite (old plan)", dot: "bg-teal-500", paid: true },
  { key: "TEST", label: "Test users", dot: "bg-amber-500" },
  { key: "FREE", label: "Free", dot: "bg-slate-400", always: true },
];

/** A thing that needs a look, in one sentence, with where to go. */
type Todo = { text: string; to: string; action: string; bad?: boolean };
type Extras = { credits: CreditsOverview | null; payments: PaymentSettingsView | null };

/**
 * The first page after signing in. Three things, in this order: what needs a
 * look, the four numbers that matter, and two charts. Everything else is
 * folded under "More numbers".
 */
export function Dashboard() {
  const [days, setDays] = useState("30");
  const [more, setMore] = useState(false);
  const metrics = useLoad<Metrics>(() => adminDashboardApi.getMetrics(), []);
  const platform = useLoad(() => adminApi.platform(Number(days)), [days]);
  // Only for the "needs a look" list: a failure here just leaves that line out.
  const extras = useLoad<Extras>(async () => {
    const [credits, payments] = await Promise.all([
      adminCreditsApi.overview().catch(() => null),
      adminApi.paymentSettings().catch(() => null),
    ]);
    return { credits, payments };
  }, []);
  const m = metrics.data;
  const p = platform.data;

  const byPlan = m?.usersByPlan;
  const plans = !m
    ? []
    : byPlan
      ? PLAN_BARS.map((b) => ({ label: b.label, count: byPlan[b.key] ?? 0, dot: b.dot, always: b.always, paid: b.paid })).filter((r) => r.always || r.count > 0)
      : [
          // An older server: its four counts, under today's names.
          { label: "Agency Elite", count: m.teamUsers ?? 0, dot: "bg-fuchsia-500", paid: true },
          { label: "Agency", count: m.eliteUsers, dot: "bg-violet-500", paid: true },
          { label: "Growth", count: m.proUsers, dot: "bg-emerald-500", paid: true },
          { label: "Starter", count: m.freelancerUsers ?? 0, dot: "bg-sky-500", paid: true },
          { label: "Free", count: m.normalUsers, dot: "bg-slate-400" },
        ];
  const total = Math.max(1, m?.totalUsers || 0);
  const paying = plans.filter((r) => r.paid).reduce((s, r) => s + r.count, 0);

  return (
    <div className="space-y-6">
      {metrics.error && <ErrorBox message={metrics.error} onRetry={metrics.reload} />}
      {metrics.loading && !m ? (
        <Loading label="Loading the numbers…" />
      ) : m ? (
        <>
          <NeedsALook todos={todos(m, p, extras.data)} checking={extras.loading || platform.loading} />

          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" data-key-numbers>
            <Stat tone="brand" icon={Users} label="Accounts" value={num(m.totalUsers)} sub={p ? `${num(p.accounts.new)} new in the last ${p.days} days` : undefined} />
            <Stat icon={BadgeCheck} label="On a paid plan" value={num(paying)} sub={`${Math.round((paying / total) * 100)}% of all accounts`} />
            <Stat icon={Sparkles} label="Used it this week" value={p ? num(p.activeUsers.last7Days) : "—"} sub={p ? `${num(p.activeUsers.today)} today` : undefined} />
            <Stat
              icon={Wallet}
              label="Money taken"
              value={`$${(m.totalRevenue || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
              sub={`${num(m.transactionCount)} payments, all time, in US$`}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Section title="People signing in each day" action={<Select label="Period" value={days} onChange={setDays} options={DAYS_OPTIONS} />}>
                <div className="p-4">
                  {platform.error ? (
                    <ErrorBox message={platform.error} onRetry={platform.reload} />
                  ) : p ? (
                    <DayColumns byDay={p.activeUsers.byDay} />
                  ) : (
                    <Loading label="Loading…" />
                  )}
                </div>
              </Section>
            </div>
            <Section title="Who is on which plan" action={<Link to="/subscriptions" className="text-xs text-primary hover:underline">See everyone</Link>}>
              <div className="space-y-3 p-4">
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                  {plans.map((r) => (
                    <div key={r.label} className={`h-full ${r.dot}`} style={{ width: `${(r.count / total) * 100}%` }} />
                  ))}
                </div>
                {plans.map((r) => (
                  <div key={r.label} className="flex items-center justify-between text-sm">
                    <span className="inline-flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${r.dot}`} /> {r.label}</span>
                    <span className="tabular-nums text-muted-foreground">{num(r.count)}</span>
                  </div>
                ))}
              </div>
            </Section>
          </div>

          <button
            type="button"
            onClick={() => setMore((v) => !v)}
            aria-expanded={more}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium hover:bg-muted"
          >
            <ChevronDown className={`h-4 w-4 transition-transform ${more ? "rotate-180" : ""}`} />
            {more ? "Hide more numbers" : "More numbers"}
          </button>

          {more && <MoreNumbers m={m} p={p} />}
        </>
      ) : null}
    </div>
  );
}

/** What deserves a look today, worked out from numbers the server already sends. */
function todos(m: Metrics, p: Platform | null, x: Extras | null): Todo[] {
  const list: Todo[] = [];
  const waiting = p?.support?.waiting ?? 0;
  if (waiting > 0) list.push({ text: `${waiting} ${waiting === 1 ? "person is" : "people are"} waiting for help`, to: "/support", action: "Open Support", bad: true });
  const losses = x?.credits?.economics.losses.length ?? 0;
  if (losses > 0) list.push({ text: `${losses} ${losses === 1 ? "feature is" : "features are"} sold for less than it costs us`, to: "/credits", action: "See which", bad: true });
  const india = x?.payments?.countries.find((c) => c.code === "IN");
  if (india && !india.canBuy) list.push({ text: "Nobody in India can buy a paid plan yet", to: "/payments", action: "See why" });
  const broken = Math.max(0, (m.totalGrants || 0) - (m.activeGrants || 0));
  if (broken > 0) list.push({ text: `${broken} connected ${broken === 1 ? "mailbox has" : "mailboxes have"} stopped working`, to: "/nylas", action: "See which" });
  const failed = p?.agent?.jobsByStatus?.FAILED ?? 0;
  if (failed > 0) list.push({ text: `${failed} hiring ${failed === 1 ? "job" : "jobs"} stopped with an error`, to: "/agent", action: "See which" });
  return list;
}

function NeedsALook({ todos, checking }: { todos: Todo[]; checking: boolean }) {
  if (todos.length === 0) {
    if (checking) return null;
    return (
      <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-sm" data-needs-a-look>
        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
        <span><b>All clear.</b> Nothing needs a look right now.</span>
      </div>
    );
  }
  return (
    <section className="rounded-xl border bg-card shadow-[var(--shadow-card)]" data-needs-a-look>
      <h2 className="flex items-center gap-2 border-b px-4 py-3 text-sm font-semibold">
        <AlertTriangle className="h-4 w-4 text-amber-500" /> Needs a look ({todos.length})
      </h2>
      <ul className="divide-y">
        {todos.map((t) => (
          <li key={t.text} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
            <span className="inline-flex items-center gap-2">
              <span className={`h-2 w-2 shrink-0 rounded-full ${t.bad ? "bg-red-500" : "bg-amber-500"}`} />
              {t.text}
            </span>
            <Link to={t.to} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              {t.action} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Everything that used to crowd the first screen. */
function MoreNumbers({ m, p }: { m: Metrics; p: Platform | null }) {
  return (
    <div className="space-y-4" data-more-numbers>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Section title={p ? `In the last ${p.days} days` : "In this period"}>
          {p ? (
            <dl className="grid grid-cols-2 gap-3 p-4 text-sm">
              <Item icon={UserPlus} k="New accounts" v={num(p.accounts.new)} />
              <Item icon={Inbox} k="Searches" v={num(p.searches)} />
              <Item icon={Bot} k="Hiring jobs running" v={num(p.agent?.jobsLive)} />
              <Item icon={Sparkles} k="ANIE chats" v={num(p.anie?.conversationsActive)} />
              <Item icon={Star} k="Average rating" v={p.feedback.rated ? `${(p.feedback.averageRating ?? 0).toFixed(1)} ★` : "—"} />
              <Item icon={LifeBuoy} k="Help requests" v={num(p.support?.count)} />
            </dl>
          ) : (
            <Loading label="Loading…" />
          )}
        </Section>
        <Section title="All time">
          <dl className="grid grid-cols-2 gap-3 p-4 text-sm">
            <Item icon={Inbox} k="CVs saved" v={num(m.totalResumes)} />
            <Item icon={Mail} k="Emails sent" v={num(m.emailsSent)} />
            <Item icon={Inbox} k="CVs from email" v={num(m.byMail)} />
            <Item icon={Inbox} k="CVs uploaded" v={num(m.byBulk)} />
            <Item icon={Mail} k="Mailboxes working" v={`${num(m.activeGrants)} of ${num(m.totalGrants)}`} />
            {p && <Item icon={Mail} k="Interview campaigns" v={num(p.interviews.campaignsCreated)} />}
          </dl>
        </Section>
        <Section title="Where accounts are">
          <div className="p-4">
            {p ? (
              <Bars data={Object.fromEntries(Object.entries(p.accounts.byCountry).map(([k, v]) => [COUNTRY_NAME[k as keyof typeof COUNTRY_NAME] || k, v]))} empty="No accounts yet." />
            ) : (
              <Loading label="Loading…" />
            )}
          </div>
        </Section>
      </div>
      <Section title="Latest activity">
        <ol className="max-h-80 divide-y overflow-y-auto">
          {m.recentActivity.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">Nothing recent.</div>
          ) : (
            m.recentActivity.map((a, i) => (
              <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-4 py-2.5 text-sm">
                <span className="min-w-0 break-words"><span className="font-medium">{a.who}</span> <span className="text-muted-foreground">{a.action}</span></span>
                <span className="text-xs tabular-nums text-muted-foreground" title={a.ts}>{fromNow(a.ts.replace(" ", "T")) || a.ts}</span>
              </li>
            ))
          )}
        </ol>
      </Section>
    </div>
  );
}

function Item({ icon: Icon, k, v }: { icon: typeof Users; k: string; v: React.ReactNode }) {
  return (
    <div className="rounded-lg border bg-muted/30 p-3">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><Icon className="h-3.5 w-3.5" /> {k}</dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums">{v}</dd>
    </div>
  );
}
