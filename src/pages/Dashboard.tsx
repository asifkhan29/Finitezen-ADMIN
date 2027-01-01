import { changeName } from "@/components/admin/plainNames";
import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, Bot, CheckCircle2, CircleAlert, FileText, Inbox, LifeBuoy, Mail, Mic, Search, Sparkles, Star, UploadCloud, UserPlus, Video } from "lucide-react";
import { COUNTRY_NAME, Section } from "@/components/admin/primitives";
import { adminDashboardApi, DashboardMetricsResponse } from "@/components/admin/api/adminDashboardService";
import type { MoneyTaken } from "@/components/admin/api/adminPaymentService";
import { adminApi, PanelSecurity, PaymentSettingsView, Platform } from "@/components/admin/api/adminApi";
import { adminCreditsApi, CreditsOverview } from "@/components/admin/api/adminCreditsApi";
import { Bars, DAYS_OPTIONS, DayColumns, Empty, ErrorBox, fmtDate, fromNow, Loading, money, num, useLoad } from "@/components/admin/kit";
import { Page } from "@/components/admin/page";
import { PAGES } from "@/components/admin/pages";
import { Choices } from "@/components/admin/strip";
import { LiveNow, useLiveNow } from "./LiveNow";
import { Visitors } from "./Visitors";
import { WhoDidWhat } from "./WhoDidWhat";

type Metrics = DashboardMetricsResponse & {
  freelancerUsers?: number;
  teamUsers?: number;
  /** People per plan key (FREE, FREELANCER_PRO, ... TEST). Older servers don't send it. */
  usersByPlan?: Record<string, number>;
};

/** The pricing sheet's plans always; test users and the retired plans only when someone is on them. */
const PLAN_BARS: { key: string; label: string; always?: boolean; paid?: boolean }[] = [
  { key: "FREE", label: "Free", always: true },
  { key: "FREELANCER_PRO", label: "Starter", always: true, paid: true },
  { key: "FREELANCER_ELITE", label: "Growth", always: true, paid: true },
  { key: "AGENCY_PRO", label: "Agency", always: true, paid: true },
  { key: "TEST", label: "Test users" },
  { key: "LITE", label: "Lite (old plan)", paid: true },
  { key: "AGENCY_ELITE", label: "Agency Elite (old plan)", paid: true },
  { key: "COMPANY", label: "Company (old plan)", paid: true },
];

/** A thing that needs a look, in one sentence, with where to go. */
type Todo = { text: string; to: string; action: string; bad?: boolean };
type Extras = { credits: CreditsOverview | null; payments: PaymentSettingsView | null; security: PanelSecurity | null };

/** The first page after signing in: the four numbers that matter, and who came, signed up and paid today. The rest is one press away. */
export function Dashboard() {
  const [days, setDays] = useState("30");
  const metrics = useLoad<Metrics>(() => adminDashboardApi.getMetrics(), []);
  const platform = useLoad(() => adminApi.platform(Number(days)), [days]);
  // Only for the "needs a look" list: a failure here just leaves that line out.
  const extras = useLoad<Extras>(async () => {
    const [credits, payments, security] = await Promise.all([
      adminCreditsApi.overview().catch(() => null),
      adminApi.paymentSettings().catch(() => null),
      adminApi.security().catch(() => null),
    ]);
    return { credits, payments, security };
  }, []);
  const live = useLiveNow();
  const m = metrics.data;
  const p = platform.data;

  const byPlan = m?.usersByPlan;
  const plans = !m
    ? []
    : byPlan
      ? PLAN_BARS.map((b) => ({ label: b.label, count: byPlan[b.key] ?? 0, always: b.always, paid: b.paid })).filter((r) => r.always || r.count > 0)
      : [
          // An older server: its four counts, under today's names.
          { label: "Free", count: m.normalUsers },
          { label: "Starter", count: m.freelancerUsers ?? 0, paid: true },
          { label: "Growth", count: m.proUsers, paid: true },
          { label: "Agency", count: m.eliteUsers, paid: true },
          { label: "Agency Elite", count: m.teamUsers ?? 0, paid: true },
        ];
  const total = Math.max(1, m?.totalUsers || 0);
  // People who paid real money. An older server doesn't say: everyone on a paid plan, however they got it.
  const paying = m?.payingUsers ?? plans.filter((r) => r.paid).reduce((s, r) => s + r.count, 0);
  const list = m ? todos(m, p, extras.data) : [];
  const checking = metrics.loading || extras.loading || platform.loading;

  const needsNumbers = (show: (m: Metrics) => React.ReactNode) =>
    m ? show(m) : metrics.error ? <ErrorBox message={metrics.error} onRetry={metrics.reload} /> : <Loading label="Loading the numbers…" />;
  const needsPeriod = (show: (p: Platform) => React.ReactNode) =>
    platform.error ? <ErrorBox message={platform.error} onRetry={platform.reload} /> : p ? show(p) : <Loading />;
  const period = <Choices label="Show" value={days} onChange={setDays} options={DAYS_OPTIONS} />;

  return (
    <div data-key-numbers>
      <Page
        page={PAGES.home}
        marks={{ today: list.length ? { n: list.length, alert: list.some((t) => t.bad) } : undefined }}
        stats={[
          { label: "People", value: m ? num(m.totalUsers) : "…", sub: p ? `${num(p.accounts.new)} new in ${p.days} days` : " " },
          { label: "Paying", value: m ? num(paying) : "…", sub: m ? `${Math.round((paying / total) * 100)}% of everyone` : " " },
          { label: "Live now", value: live.data ? num(live.data.people.length) : live.error ? "—" : "…", sub: p ? `${num(p.activeUsers.today)} in 24 hours, ${num(p.activeUsers.last7Days)} in 7 days` : " " },
          {
            label: "Money taken",
            value: !m ? "…" : m.taken ? <MoneyBoth taken={m.taken} /> : money(Math.round((m.totalRevenue || 0) * 100), "usd"),
            sub: m ? `${num(m.transactionCount)} ${m.transactionCount === 1 ? "payment" : "payments"} so far` : " ",
          },
        ]}
        show={{
          today: needsNumbers(() => <NeedsALook todos={list} checking={checking} />),
          live: <LiveNow live={live} />,
          did: <WhoDidWhat />,
          from: <Visitors />,
          visits: (
            <>
              {period}
              <Section title="People signing in each day">
                <div className="p-4 sm:p-5">{needsPeriod((p) => <DayColumns byDay={p.activeUsers.byDay} />)}</div>
              </Section>
            </>
          ),
          plans: needsNumbers(() => (
            <Section
              title="People on each plan"
              action={
                <Link to="/users?tab=plans" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                  See who <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              }
            >
              <div className="p-4 sm:p-5">
                <Bars data={Object.fromEntries(plans.map((r) => [r.label, r.count]))} order={plans.map((r) => r.label)} name={(k) => k} empty="No accounts yet." />
              </div>
            </Section>
          )),
          use: <WhatPeopleDo metrics={needsNumbers} platform={needsPeriod} days={days} setDays={setDays} />,
          places: (
            <Section title="Accounts in each country">
              <div className="p-4 sm:p-5">
                {needsPeriod((p) => (
                  <Bars data={p.accounts.byCountry} name={(k) => COUNTRY_NAME[k as keyof typeof COUNTRY_NAME] || k} empty="No accounts yet." />
                ))}
              </div>
            </Section>
          ),
          latest: needsNumbers((m) => <Latest m={m} />),
        }}
      />
    </div>
  );
}

/** Razorpay's rupees and Stripe's dollars, next to each other: never added into one number. */
function MoneyBoth({ taken }: { taken: MoneyTaken[] }) {
  return (
    <span className="flex flex-wrap items-baseline gap-x-3" data-money-both>
      {taken.map((t) => (
        <span key={t.service + t.currency} className="whitespace-nowrap" title={t.service === "RAZORPAY" ? "Through Razorpay" : "Through Stripe"}>
          {money(t.amountMinor, t.currency).replace(/\.00$/, "")}
        </span>
      ))}
    </span>
  );
}

/** What deserves a look today, worked out from numbers the server already sends. */
function todos(m: Metrics, p: Platform | null, x: Extras | null): Todo[] {
  const list: Todo[] = [];
  const wrong = x?.security?.wrongLastDay ?? 0;
  if (wrong >= 10) list.push({ text: `${wrong} wrong tries to get into this admin panel since yesterday`, to: "/security", action: "See them", bad: true });
  const waiting = p?.support?.waiting ?? 0;
  if (waiting > 0) list.push({ text: `${waiting} ${waiting === 1 ? "person is" : "people are"} waiting for help`, to: "/messages", action: "Answer them", bad: true });
  const pay = m.paymentsToDo ?? 0;
  if (pay > 0) list.push({ text: `${pay} ${pay === 1 ? "payment needs" : "payments need"} you: a refund to make, or a dispute to answer`, to: "/money", action: "See which", bad: true });
  const rzp = x?.payments?.razorpay;
  if (rzp?.lastRefusedAt && (!rzp.lastEventAt || rzp.lastRefusedAt > rzp.lastEventAt)) {
    list.push({ text: "Razorpay's messages are being refused, so payments and refunds may not show", to: "/money?tab=taking", action: "See why", bad: true });
  }
  const losses = x?.credits?.economics.losses.length ?? 0;
  if (losses > 0) list.push({ text: `${losses} ${losses === 1 ? "feature is" : "features are"} sold for less than it costs us`, to: "/credits", action: "See which", bad: true });
  const india = x?.payments?.countries.find((c) => c.code === "IN");
  if (india && !india.canBuy) list.push({ text: "Nobody in India can buy a paid plan yet", to: "/money?tab=taking", action: "See why" });
  const failed = p?.agent?.jobsByStatus?.FAILED ?? 0;
  if (failed > 0) list.push({ text: `${failed} hiring ${failed === 1 ? "job" : "jobs"} stopped with an error`, to: "/agent?status=FAILED", action: "See which" });
  return list;
}

function NeedsALook({ todos, checking }: { todos: Todo[]; checking: boolean }) {
  if (todos.length === 0) {
    if (checking) return <Loading label="Checking what needs a look…" />;
    return (
      <div className="px-card flex flex-col items-center gap-3 px-4 py-14 text-center" data-needs-a-look>
        <span className="grid h-14 w-14 place-items-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-7 w-7" aria-hidden />
        </span>
        <p className="text-lg font-semibold">All clear</p>
        <p className="text-sm text-muted-foreground">Nothing needs a look right now.</p>
      </div>
    );
  }
  return (
    <ul className="grid gap-3" data-needs-a-look>
      {todos.map((t) => (
        <li key={t.text}>
          <Link to={t.to} className="px-card px-row flex items-center gap-4 p-4 sm:p-5">
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${t.bad ? "bg-rose-500/12 text-rose-700 dark:text-rose-300" : "bg-amber-500/15 text-amber-700 dark:text-amber-300"}`}>
              {t.bad ? <CircleAlert className="h-5 w-5" aria-label="Important" /> : <AlertTriangle className="h-5 w-5" aria-hidden />}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <span className="min-w-0 font-medium">{t.text}</span>
              <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary">
                {t.action} <ArrowRight className="h-4 w-4" aria-hidden />
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function WhatPeopleDo({
  metrics,
  platform,
  days,
  setDays,
}: {
  metrics: (show: (m: Metrics) => React.ReactNode) => React.ReactNode;
  platform: (show: (p: Platform) => React.ReactNode) => React.ReactNode;
  days: string;
  setDays: (d: string) => void;
}) {
  const [when, setWhen] = useState(days);
  const pick = (v: string) => {
    setWhen(v);
    if (v !== "all") setDays(v);
  };
  return (
    <div className="space-y-4" data-more-numbers>
      <Choices label="Show" value={when} onChange={pick} options={[...DAYS_OPTIONS, { value: "all", label: "Since the start" }]} />
      {when === "all"
        ? metrics((m) => (
            <Tiles>
              <Item icon={FileText} k="CVs saved" v={num(m.totalResumes)} />
              <Item icon={Inbox} k="CVs that came by email" v={num(m.byMail)} />
              <Item icon={UploadCloud} k="CVs uploaded" v={num(m.byBulk)} />
              <Item icon={Mail} k="Emails sent" v={num(m.emailsSent)} />
              <Item icon={Mail} k="Mailboxes in use" v={num(m.activeGrants)} />
            </Tiles>
          ))
        : platform((p) => (
            <Tiles>
              <Item icon={UserPlus} k="New accounts" v={num(p.accounts.new)} />
              <Item icon={Search} k="Searches" v={num(p.searches)} />
              <Item icon={Sparkles} k="ANIE chats" v={num(p.anie?.conversationsActive)} />
              <Item icon={Video} k="Interview campaigns" v={num(p.interviews.campaignsCreated)} />
              <Item icon={Star} k="Average rating" v={p.feedback.rated ? `${(p.feedback.averageRating ?? 0).toFixed(1)} ★` : "—"} />
              <Item icon={LifeBuoy} k="Help requests" v={num(p.support?.count)} />
              <Item icon={Mic} k="Interviews taken" v={num(p.interviews.sessionsByStatus?.COMPLETED)} />
              <Item icon={Bot} k="Hiring jobs running now" v={num(p.agent?.jobsLive)} />
            </Tiles>
          ))}
    </div>
  );
}

const Tiles = ({ children }: { children: React.ReactNode }) => <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{children}</dl>;

function Item({ icon: Icon, k, v }: { icon: typeof Star; k: string; v: React.ReactNode }) {
  return (
    <div className="px-card p-4 sm:p-5">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accent-foreground"><Icon className="h-4 w-4" aria-hidden /></span>
      <dt className="mt-3 text-sm text-muted-foreground">{k}</dt>
      <dd className="text-2xl font-semibold tracking-[-0.03em]">{v}</dd>
    </div>
  );
}

function Latest({ m }: { m: Metrics }) {
  return (
    <Section title="Latest">
      {m.recentActivity.length === 0 ? (
        <Empty>Nothing recent.</Empty>
      ) : (
        <ol className="divide-y">
          {m.recentActivity.map((a, i) => (
            <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-3 text-sm sm:px-5">
              <span className="min-w-0 break-words"><span className="font-semibold">{a.who !== "System Node" ? a.who : a.action.startsWith("ADMIN_") ? "Admin" : "System"}</span>{" "}<span className="text-muted-foreground">{changeName(a.action)}</span></span>
              <span className="text-xs text-muted-foreground" title={fmtDate(a.ts)}>{fromNow(a.ts) || a.ts}</span>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}
