import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CountryPill, Person, Section } from "@/components/admin/primitives";
import { PERIODS, type Period } from "@/components/admin/api/adminGrowthApi";
import { adminLiveApi, howLong, type AppVisit, type LivePerson, type PersonUse, type Used } from "@/components/admin/api/adminLiveApi";
import { type Col, DataTable, ErrorBox, fmtDate, fromNow, Loading, num, useLoad } from "@/components/admin/kit";
import { Choices } from "@/components/admin/strip";

/** How often the list of who is here asks again, while this page is in front of you. */
const AGAIN_MS = 10_000;

/** The green dot of someone in the app at this moment. */
export const LiveDot = ({ label = "Live now" }: { label?: string }) => (
  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
    <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 motion-safe:animate-pulse" aria-hidden />
    {label}
  </span>
);

const Small = ({ children }: { children: React.ReactNode }) => <div className="text-xs text-muted-foreground">{children}</div>;

/** Who is in the app, asked again every few seconds. */
export function useLiveNow() {
  const live = useLoad(() => adminLiveApi.now(), []);
  const { reload } = live;
  useEffect(() => {
    const again = () => document.visibilityState === "visible" && void reload();
    const t = window.setInterval(again, AGAIN_MS);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", again);
    };
  }, [reload]);
  return live;
}

const who = (p: { userId: string; name: string | null; email: string }) => (
  <Link to={`/users/${encodeURIComponent(p.userId)}?tab=activity`} className="block hover:underline">
    <Person name={p.name} email={p.email} />
  </Link>
);

/** From one moment to another, both by the server's clock: the admin's own may be wrong. */
const between = (from: string, to: string) => howLong(Math.max(0, new Date(to).getTime() - new Date(from).getTime()));

const liveCols = (at: string): Col<LivePerson>[] => [
  { label: "Who", lead: true, cell: who },
  {
    label: "Using",
    cell: (p) => (
      <>
        <LiveDot label={p.feature} />
        <Small>for {between(p.featureSince, at)}</Small>
      </>
    ),
  },
  {
    label: "Time in the app",
    cell: (p) => (
      <>
        {howLong(p.ms)}
        <Small>came at{"\u00a0"}{new Date(p.since).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s/g, "\u00a0")}</Small>
      </>
    ),
  },
  { label: "On", cell: (p) => p.device || "Not known" },
  { label: "Country", cell: (p) => <CountryPill c={p.country} /> },
];

/** "Search 12 min, ANIE chat 4 min", the longest first. */
export const Parts = ({ used, most = 3 }: { used: Used[]; most?: number }) => (
  <span>
    {used.slice(0, most).map((u) => `${u.feature} ${howLong(u.ms)}`).join(", ") || "Only looked in"}
    {used.length > most && <span className="text-muted-foreground">, and {used.length - most} more</span>}
  </span>
);

const PEOPLE: Col<PersonUse>[] = [
  { label: "Who", lead: true, cell: who },
  { label: "Time in the app", cell: (p) => <span className="whitespace-nowrap font-semibold">{howLong(p.ms)}</span> },
  { label: "Times", right: true, cell: (p) => num(p.visits) },
  { label: "What they used", cell: (p) => <Parts used={p.features} /> },
  { label: "Last active", cell: (p) => <span title={fmtDate(p.lastAt)}>{fromNow(p.lastAt)}</span> },
];

/** Home, "Live": who is using the app at this moment, and below it who used it, how long and what for. */
export function LiveNow({ live }: { live: ReturnType<typeof useLiveNow> }) {
  const [period, setPeriod] = useState<Period>("today");
  const usage = useLoad(() => adminLiveApi.usage(period), [period]);
  const people = live.data?.people ?? [];
  const u = usage.data;
  return (
    <>
      <Section
        title={live.data ? `${num(people.length)} ${people.length === 1 ? "person is" : "people are"} using the app now` : "Using the app now"}
        sub="Checked again every 10 seconds. Someone who closes the app, or goes to another tab, is gone from here at once."
      >
        {live.data ? (
          <div data-live-now>
            {live.error && <div className="p-4"><ErrorBox message={live.error} onRetry={live.reload} /></div>}
            <DataTable cols={liveCols(live.data.at)} rows={people} keyOf={(p) => p.userId} what="people" empty="Nobody is in the app at this moment." />
          </div>
        ) : live.error ? (
          <div className="p-4"><ErrorBox message={live.error} onRetry={live.reload} /></div>
        ) : (
          <Loading />
        )}
      </Section>

      <Choices label="Show" value={period} onChange={(v) => setPeriod(v as Period)} options={PERIODS} />
      {usage.error ? (
        <ErrorBox message={usage.error} onRetry={usage.reload} />
      ) : !u ? (
        <Loading />
      ) : (
        <div className={`space-y-4 transition-opacity ${usage.loading ? "opacity-50" : ""}`} aria-busy={usage.loading}>
          <Section
            title="Who used it, and for how long"
            sub={`${num(u.people.length)} ${u.people.length === 1 ? "person" : "people"}, ${num(u.visits)} ${u.visits === 1 ? "time" : "times"}, ${howLong(u.ms)} in all.${u.since ? ` Counted since ${fmtDate(u.since, false)}.` : ""}`}
          >
            <DataTable key={period} cols={PEOPLE} rows={u.people} keyOf={(p) => p.userId} what="people" empty="Nobody used the app in this period." />
          </Section>
          <Section title="Which features they used" sub="By time. One person can be in several.">
            <DataTable
              key={period}
              rows={u.features}
              keyOf={(f) => f.feature}
              what="features"
              empty="Nothing yet."
              cols={[
                { label: "Feature", lead: true, cell: (f) => <span className="font-semibold">{f.feature}</span> },
                { label: "Time", cell: (f) => <span className="whitespace-nowrap">{howLong(f.ms)}</span> },
                { label: "People", right: true, cell: (f) => num(f.people) },
                { label: "Opened", right: true, cell: (f) => num(f.opens) },
              ]}
            />
          </Section>
        </div>
      )}
    </>
  );
}

const VISITS: Col<AppVisit>[] = [
  {
    label: "When",
    lead: true,
    cell: (v) => (
      <>
        <span className="font-semibold">{fmtDate(v.start)}</span>
        {v.live ? <div className="text-xs"><LiveDot /></div> : <Small>until {fmtDate(v.last)}</Small>}
      </>
    ),
  },
  { label: "Time in the app", cell: (v) => <span className="whitespace-nowrap">{howLong(v.ms)}</span> },
  { label: "What they used", cell: (v) => <Parts used={v.features} most={6} /> },
  { label: "On", cell: (v) => v.device || "Not known" },
];

/** One person's page, Activity: every time they used the app. */
export function TheirVisits({ userId }: { userId: string }) {
  const { data, error, loading, reload } = useLoad(() => adminLiveApi.visits(userId), [userId]);
  return (
    <Section title="When they used the app" sub="The last 100 times, newest first. Half an hour away starts a new one.">
      {error ? <div className="p-4"><ErrorBox message={error} onRetry={reload} /></div> : !data ? loading && <Loading /> : (
        <DataTable cols={VISITS} rows={data} keyOf={(v) => v.start} what="times" empty="Nothing yet. This is counted since 1 January 2027, once they agreed to the new privacy policy." />
      )}
    </Section>
  );
}
