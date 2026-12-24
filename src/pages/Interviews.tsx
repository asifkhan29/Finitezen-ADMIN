import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { X } from "lucide-react";
import { Pill, SearchInput, Section, Stat } from "@/components/admin/primitives";
import { adminApi, type InterviewRow, type InterviewState, type InterviewsView } from "@/components/admin/api/adminApi";
import { Bars, Btn, compact, DataTable, DAYS_OPTIONS, ErrorBox, fmtDate, Loading, num, Toolbar, usd, useLoad } from "@/components/admin/kit";
import { Page, useTab } from "@/components/admin/page";
import { PAGES } from "@/components/admin/pages";
import { Choices } from "@/components/admin/strip";

export const STATE_NAME: Record<InterviewState, string> = {
  WAITING: "Scheduled",
  RUNNING: "Running now",
  DONE: "Done",
  NOT_TAKEN: "Not taken",
  NO_SCORE: "No score",
};
export const STATE_TONE: Record<InterviewState, "ok" | "warn" | "bad" | "info" | "muted"> = {
  WAITING: "warn",
  RUNNING: "ok",
  DONE: "info",
  NOT_TAKEN: "muted",
  NO_SCORE: "bad",
};
const BOOKED_BY: Record<string, string> = { AGENT: "Hiring agent", RECRUITER: "Recruiter", ANIE: "ANIE chat", UNKNOWN: "Not known (older)" };
export const bookedByName = (b?: string | null) => BOOKED_BY[b || "UNKNOWN"] || BOOKED_BY.UNKNOWN;

/** Credits can be parts of one: 36, 37.5. */
export const creditNum = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });

/** How long it took so far: "12 min", "45 sec". */
export function howLong(seconds: number | null) {
  if (seconds == null) return "—";
  return seconds < 60 ? `${seconds} sec` : `${num(Math.round(seconds / 60))} min`;
}

/** The one date that matters for where it stands. */
function whenLine(r: InterviewRow) {
  if (r.state === "RUNNING") return r.startedAt ? `since ${fmtDate(r.startedAt)}` : "";
  if (r.state === "DONE" || r.state === "NO_SCORE") return fmtDate(r.endedAt);
  if (r.state === "NOT_TAKEN") return r.closesAt ? `link closed ${fmtDate(r.closesAt)}` : "";
  const opens = r.opensAt && new Date(r.opensAt).getTime() > Date.now();
  return opens ? `opens ${fmtDate(r.opensAt)}` : r.closesAt ? `open until ${fmtDate(r.closesAt)}` : "";
}

/** What it used, or why there is no number: never a zero that isn't one. */
function Used({ r, children }: { r: InterviewRow; children: (u: NonNullable<InterviewRow["use"]>) => React.ReactNode }) {
  if (r.use) return <>{children(r.use)}</>;
  const took = r.state === "RUNNING" || r.state === "DONE" || r.state === "NO_SCORE";
  return <span className="text-xs text-muted-foreground">{took ? "not counted" : "—"}</span>;
}

/** Every AI interview on every account: where it stands, how it went, and what it used. */
export function Interviews() {
  const [tab] = useTab(PAGES.interviews.parts.map((p) => p.id));
  // A person's page links here with ?owner=, Home with ?state=RUNNING.
  const [params, setParams] = useSearchParams();
  const owner = params.get("owner") || "";
  const askedState = params.get("state");
  const [days, setDays] = useState("30");
  const [state, setState] = useState<string>(askedState && askedState in STATE_NAME ? askedState : "All");
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  // One report holds the list, the totals and the people.
  const { data, error, loading, reload } = useLoad(
    () => adminApi.interviews({ days: Number(days), state, owner, q: term }),
    [days, state, owner, term],
  );
  // While one is running, its numbers move: look again every half minute.
  const running = (data?.totals.running ?? 0) > 0;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => document.visibilityState === "visible" && reload(), 30_000);
    return () => clearInterval(t);
  }, [running, reload]);

  const period = <Choices label="Show" value={days} onChange={setDays} options={DAYS_OPTIONS} />;
  const needs = (show: (v: InterviewsView) => React.ReactNode) => (
    <>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data ? show(data) : loading ? <Loading label="Loading interviews…" /> : null}
    </>
  );
  const clearOwner = () =>
    setParams((p) => {
      p.delete("owner");
      return p;
    }, { replace: true });

  const t = data?.totals;
  // The counts are of every interview in the period, so they step aside while something narrows the list.
  const count = (n?: number) => (term || owner ? undefined : n);

  return (
    <Page
      page={PAGES.interviews}
      marks={tab === "all" ? undefined : { all: { n: t?.booked } }}
      show={{
        all: (
          <>
            <Toolbar>
              <SearchInput value={q} onChange={setQ} placeholder="Candidate, job, company or recruiter" />
              {period}
              <Choices
                label="Which"
                value={state}
                onChange={setState}
                options={[
                  { value: "All", label: "All", n: count(t?.booked) },
                  { value: "WAITING", label: STATE_NAME.WAITING, n: count(t?.waiting) },
                  { value: "RUNNING", label: STATE_NAME.RUNNING, n: count(t?.running) },
                  { value: "DONE", label: STATE_NAME.DONE, n: count(t?.done) },
                  { value: "NOT_TAKEN", label: STATE_NAME.NOT_TAKEN, n: count(t?.notTaken) },
                  { value: "NO_SCORE", label: STATE_NAME.NO_SCORE, n: count(t?.noScore), alert: (count(t?.noScore) ?? 0) > 0 },
                ]}
              />
            </Toolbar>
            {owner && (
              <div className="px-note flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 break-words">Only interviews of <b>{data?.rows[0]?.ownerEmail || "this account"}</b>.</span>
                <Btn onClick={clearOwner}><X className="h-3.5 w-3.5" aria-hidden /> Show everyone's</Btn>
              </div>
            )}
            {needs((v) => <List v={v} />)}
          </>
        ),
        results: (
          <>
            {period}
            {needs((v) => <Results v={v} />)}
          </>
        ),
        people: (
          <>
            {period}
            {needs((v) => <People v={v} />)}
          </>
        ),
      }}
    />
  );
}

function List({ v }: { v: InterviewsView }) {
  const navigate = useNavigate();
  return (
    <Section
      title={`${num(v.matching)} ${v.matching === 1 ? "interview" : "interviews"}`}
      sub={v.more || v.matching > v.rows.length ? "The newest are shown. Choose fewer days or search to see others." : undefined}
    >
      <DataTable
        rows={v.rows}
        keyOf={(r) => r.id}
        onOpen={(r) => navigate(`/interviews/${r.id}`)}
        empty="No interview matches. Try more days, another choice, or clear the search."
        what="interviews"
        cols={[
          {
            label: "Candidate",
            lead: true,
            cell: (r) => (
              <>
                <Link to={`/interviews/${r.id}`} className="break-words font-semibold hover:underline">{r.candidateName || r.candidateEmail || "No name"}</Link>
                <div className="break-words text-xs text-muted-foreground">{[r.role, r.company].filter(Boolean).join(", ") || "No job title"}</div>
              </>
            ),
          },
          {
            label: "Status",
            cell: (r) => (
              <>
                <Pill tone={STATE_TONE[r.state]}>{STATE_NAME[r.state]}</Pill>
                <div className="mt-1 text-xs text-muted-foreground">{whenLine(r)}</div>
              </>
            ),
          },
          {
            label: "Booked by",
            cell: (r) => (
              <>
                {r.ownerUserId ? <Link to={`/users/${r.ownerUserId}`} className="break-words hover:underline">{r.ownerEmail || "Deleted account"}</Link> : "—"}
                <div className="text-xs text-muted-foreground">{bookedByName(r.bookedBy)}</div>
              </>
            ),
          },
          {
            label: "Result",
            cell: (r) => (
              <>
                <Result r={r} />
                {r.seconds != null && <div className="text-xs text-muted-foreground">{r.state === "RUNNING" ? `${howLong(r.seconds)} so far` : `took ${howLong(r.seconds)}`}</div>}
              </>
            ),
          },
          { label: "AI tokens", right: true, cell: (r) => <Used r={r}>{(u) => compact(u.tokensIn + u.tokensOut)}</Used> },
          { label: "Our cost", right: true, cell: (r) => <Used r={r}>{(u) => usd(u.costUsd)}</Used> },
          { label: "Credits", right: true, cell: (r) => <CreditsCell r={r} /> },
        ]}
      />
    </Section>
  );
}

function Result({ r }: { r: InterviewRow }) {
  if (!r.verdict) return r.state === "RUNNING" ? null : <span className="text-muted-foreground">—</span>;
  return (
    <span className="whitespace-nowrap">
      <span className="font-medium">{r.verdict === "PASS" ? "Passed" : "Not passed"}</span>
      {r.score != null && <span className="text-muted-foreground">, {r.score} of 100</span>}
    </span>
  );
}

function CreditsCell({ r }: { r: InterviewRow }) {
  if (!r.credits) return <span className="text-muted-foreground">—</span>;
  if (r.credits.settled) return <>{creditNum(r.credits.used)}</>;
  return <span className="whitespace-nowrap">{creditNum(r.credits.held - r.credits.back)} <span className="text-xs text-muted-foreground">held</span></span>;
}

function Results({ v }: { v: InterviewsView }) {
  const t = v.totals;
  const taken = t.done + t.noScore;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Booked" value={num(t.booked)} sub={`in ${v.days} days`} />
        <Stat label="Taken" value={num(taken)} sub={`${num(t.running)} running now`} />
        <Stat label="Passed" value={num(t.passed)} sub={`${num(t.failed)} not passed`} />
        <Stat label="Minutes" value={num(t.minutes)} sub="spent in interviews" />
        <Stat label="Credits used" value={creditNum(t.creditsUsed)} sub={`${creditNum(t.creditsHeld)} held, ${creditNum(t.creditsBack)} given back`} />
        <Stat label="AI tokens" value={compact(t.tokensIn + t.tokensOut)} sub={`${compact(t.tokensIn)} read, ${compact(t.tokensOut)} written`} />
        <Stat label="Our cost" value={usd(t.costUsd)} sub={`AI ${usd(t.aiUsd)}, voice ${usd(t.voiceUsd)}`} />
        <Stat label="Cost of one" value={t.counted ? usd(t.costUsd / t.counted) : "—"} sub={t.counted ? `average of ${num(t.counted)} counted` : "none counted yet"} />
      </div>
      <p className="px-1 text-xs text-muted-foreground">
        Tokens and cost are counted from this version on ({num(t.counted)} of {num(taken + t.running)} taken in this period). Costs are estimates at the prices we pay.
      </p>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Section title="Where they stand">
          <div className="p-4 sm:p-5">
            <Bars
              data={{ WAITING: t.waiting, RUNNING: t.running, DONE: t.done, NOT_TAKEN: t.notTaken, NO_SCORE: t.noScore }}
              order={Object.keys(STATE_NAME)}
              name={(k) => STATE_NAME[k as InterviewState]}
              empty="No interviews in this period."
            />
          </div>
        </Section>
        <Section title="Who booked them">
          <div className="p-4 sm:p-5"><Bars data={t.bookedBy} order={Object.keys(t.bookedBy)} name={bookedByName} empty="No interviews in this period." /></div>
        </Section>
      </div>
    </>
  );
}

function People({ v }: { v: InterviewsView }) {
  return (
    <Section title="Who books the most">
      <DataTable
        rows={v.people}
        keyOf={(p) => p.userId}
        empty="No interviews in this period."
        what="people"
        cols={[
          { label: "Person", lead: true, cell: (p) => <Link to={`/users/${p.userId}`} className="break-words font-semibold hover:underline">{p.email || "Deleted account"}</Link> },
          { label: "Booked", right: true, cell: (p) => num(p.booked) },
          { label: "Taken", right: true, cell: (p) => num(p.done) },
          { label: "Minutes", right: true, cell: (p) => num(p.minutes) },
          { label: "Credits used", right: true, cell: (p) => creditNum(p.creditsUsed) },
          { label: "AI tokens", right: true, cell: (p) => (p.tokens ? compact(p.tokens) : "—") },
          { label: "Our cost", right: true, cell: (p) => (p.costUsd ? usd(p.costUsd) : "—") },
        ]}
      />
    </Section>
  );
}
