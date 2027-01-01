import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { adminSalesApi, type Note, type Problem, type Raised, type Result, type Sure, type Verdict } from "@/components/admin/api/adminSalesApi";
import { Btn, Empty, ErrorBox, fmtDate, fmtDay, Loading, num, useLoad } from "@/components/admin/kit";
import { Pill, Section } from "@/components/admin/primitives";
import { Choices } from "@/components/admin/strip";
import { Entry, MEANING } from "./Sales";
import { Pager, PersonDialog } from "./SalesPeople";

/* WHAT GOES WRONG, WHY, WHAT IT CHANGED, AND WHETHER THAT HELPED. What people say, and everything it wrote down. */

type View = "problems" | "people" | "diary";
const VIEWS: { value: View; label: string }[] = [
  { value: "problems", label: "What goes wrong" },
  { value: "people", label: "What people say" },
  { value: "diary", label: "The whole diary" },
];

export function SalesProblems() {
  const [params, setParams] = useSearchParams();
  const view = VIEWS.find((v) => v.value === params.get("show"))?.value ?? "problems";
  return (
    <>
      <Choices label="Show" value={view} onChange={(v) => setParams(v === "problems" ? { tab: "problems" } : { tab: "problems", show: v }, { replace: true })} options={VIEWS} />
      {view === "diary" ? <Diary /> : <Found view={view} />}
    </>
  );
}

function Found({ view }: { view: View }) {
  const { data, error, reload } = useLoad(() => adminSalesApi.problems(), []);
  const [person, setPerson] = useState<string | null>(null);
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  if (view === "people") {
    return (
      <>
        <Section title="What people bring up when they write back" sub={data.raised.people > 0 ? `${num(data.raised.people)} ${data.raised.people === 1 ? "person" : "people"} in the last 90 days. Someone who says it three times counts once.` : "The last 90 days."}>
          {data.raised.topics.length === 0 ? (
            <Empty>Nobody has brought anything up yet. The agent reads every answer and sorts what people say in here.</Empty>
          ) : (
            <ul className="divide-y">{data.raised.topics.map((t) => <Topic key={t.topic} t={t} most={data.raised.topics[0].people} onPerson={setPerson} />)}</ul>
          )}
        </Section>
        {person && <PersonDialog id={person} onClose={() => setPerson(null)} onChange={reload} />}
      </>
    );
  }
  return (
    <>
      {data.open.length === 0 && <Section title="What goes wrong now"><Empty>Nothing it can see. It looks at everything each morning, and what it finds is kept here with what came of it.</Empty></Section>}
      {data.open.map((p) => <Story key={p.problem.id} p={p} />)}
      {data.past.length > 0 && (
        <Section title="Over" sub="What went wrong before, and how it ended. When one comes back, its story goes on.">
          <ul className="divide-y">{data.past.map((p) => <Past key={p.problem.id} p={p} />)}</ul>
        </Section>
      )}
    </>
  );
}

// ── one problem ────────────────────────────────────────────────────────

const SURE: Record<Sure, string> = { LOW: "not sure yet", MEDIUM: "fairly sure", HIGH: "sure" };
const VERDICT: Record<Verdict, { label: string; tone: "muted" | "ok" | "warn" | "bad" }> = {
  EARLY: { label: "Too early to say", tone: "muted" },
  BETTER: { label: "It helped", tone: "ok" },
  SAME: { label: "No difference", tone: "warn" },
  WORSE: { label: "Got worse", tone: "bad" },
};

function Story({ p }: { p: Problem }) {
  const q = p.problem;
  const why = q.whys[q.whys.length - 1];
  return (
    <Section
      title={q.place}
      sub={`Since ${fmtDay(q.since)}${q.back > 0 ? `. It was over and came back${q.back > 1 ? ` ${q.back} times` : ""}` : ""}`}
      action={<>{(q.yours || why?.yours) && <Pill tone="warn">Needs you</Pill>}<Pill tone={q.level === "STOP" ? "bad" : "warn"}>{q.level === "STOP" ? "Stops it" : "Costs results"}</Pill></>}
    >
      <Told p={p} />
    </Section>
  );
}

function Told({ p }: { p: Problem }) {
  const q = p.problem;
  const why = q.whys[q.whys.length - 1];
  const before = q.whys.slice(0, -1).reverse();
  return (
    <div className="space-y-5 p-4 text-sm sm:p-5">
      <Part name="What it sees">
        <p>{q.seen}</p>
        {q.first && q.first !== q.seen && <p className="text-muted-foreground">On the first day: {q.first}</p>}
        {q.doing && q.state === "OPEN" && <p className="text-muted-foreground">Every day: {q.doing}</p>}
      </Part>
      {why && (
        <Part name="Why, it thinks" mark={SURE[why.sure]}>
          <p>{why.why}</p>
          {why.from && <p className="text-muted-foreground"><b className="font-semibold">It rests on:</b> {why.from}</p>}
          {why.or && <p className="text-muted-foreground"><b className="font-semibold">It could also be:</b> {why.or}</p>}
          {before.length > 0 && (
            <details>
              <summary className="cursor-pointer text-xs font-semibold text-primary">What it thought before ({num(before.length)})</summary>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">{before.map((w) => <li key={w.at}>{fmtDay(w.at)}: {w.why}</li>)}</ul>
            </details>
          )}
        </Part>
      )}
      {why?.change && (
        <Part name="What has to change" mark={why.yours ? "only you can do it" : undefined}>
          <p>{why.change}</p>
          {why.shows && <p className="text-muted-foreground"><b className="font-semibold">Right if:</b> {why.shows}</p>}
        </Part>
      )}
      {q.steps.length > 0 && (
        <Part name="What it did, and what came of it">
          <ul className="space-y-3">
            {q.steps.map((s, i) => ({ s, r: p.results[i] })).reverse().map(({ s, r }, i) => (
              <li key={s.at + i} className="px-tile px-3.5 py-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="min-w-0 flex-1 basis-52 font-semibold">{s.what}</span>
                  {r && <Pill tone={VERDICT[r.verdict].tone}>{VERDICT[r.verdict].label}</Pill>}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">{fmtDate(s.at)}{s.strategyId && <> · <Link to="/sales?tab=strategies" className="font-semibold text-primary hover:underline">See the strategy</Link></>}</p>
                {r && <Compare r={r} />}
              </li>
            ))}
          </ul>
        </Part>
      )}
    </div>
  );
}

function Part({ name, mark, children }: { name: string; mark?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-5 gap-y-1 lg:grid-cols-[10.5rem_1fr]">
      <h3 className="font-semibold">{name}{mark && <span className="font-normal text-muted-foreground"> ({mark})</span>}</h3>
      <div className="min-w-0 space-y-1.5 [overflow-wrap:anywhere]">{children}</div>
    </div>
  );
}

/** So many of so many, before the change and since. */
function Compare({ r }: { r: Result }) {
  const rows: [string, number, number][] = [["Before", r.before, r.beforeAll], ["Since", r.after, r.afterAll]];
  const top = Math.max(...rows.map(([, n, of]) => (of ? n / of : 0)), 0.0001);
  return (
    <>
      <ul className="mt-2 space-y-1">
        {rows.map(([name, n, of]) => (
          <li key={name} className="grid grid-cols-[3.25rem_minmax(0,1fr)_minmax(8rem,auto)] items-center gap-3 text-xs">
            <span className="text-muted-foreground">{name}</span>
            <span className="px-meter !h-2"><span style={{ width: `${of ? (n / of / top) * 100 : 0}%` }} /></span>
            <span className="text-right tabular-nums"><b className="font-semibold">{num(n)}</b> of {num(of)} {r.of}</span>
          </li>
        ))}
      </ul>
      {r.verdict === "EARLY" && r.afterAll < r.need && <p className="mt-1 text-xs text-muted-foreground">It takes {num(r.need)} people after the change to say. {num(r.afterAll)} so far.</p>}
    </>
  );
}

function Past({ p }: { p: Problem }) {
  const [open, setOpen] = useState(false);
  const q = p.problem;
  const good = p.results.filter((r) => r?.verdict === "BETTER").length;
  return (
    <li>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3.5 text-sm sm:px-5">
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-semibold">{q.place}</p>
          <p className="text-muted-foreground">{fmtDay(q.since)} to {fmtDay(q.endedAt)}. {q.state === "SOLVED" ? q.ended ?? "It isn't there any more." : "Too few people were left to see whether it is over."}</p>
        </div>
        <Pill tone={q.state === "SOLVED" ? "ok" : "muted"}>{q.state === "SOLVED" ? (good > 0 ? "Solved, the change helped" : "Solved") : "Nobody knows"}</Pill>
        <Btn onClick={() => setOpen((v) => !v)} aria-expanded={open}>{open ? "Close" : "The story"}</Btn>
      </div>
      {open && <Told p={p} />}
    </li>
  );
}

// ── what people say ────────────────────────────────────────────────────

function Topic({ t, most, onPerson }: { t: Raised; most: number; onPerson: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="px-4 py-3.5 text-sm sm:px-5">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-left sm:grid-cols-[minmax(0,17rem)_1fr_auto]">
        <span className="font-semibold">{t.label}</span>
        <span className="px-meter order-last col-span-2 !h-2.5 sm:order-none sm:col-span-1"><span style={{ width: `${(t.people / most) * 100}%` }} /></span>
        <span className="tabular-nums sm:min-w-64 sm:text-right"><b className="font-semibold">{num(t.people)}</b> {t.people === 1 ? "person" : "people"}<span className="text-muted-foreground">, {num(t.interested)} interested, {num(t.signedUp)} signed up</span></span>
      </button>
      <button type="button" onClick={() => setOpen((v) => !v)} className="mt-1.5 text-xs font-semibold text-primary hover:underline">{open ? "Hide" : "Show"} what they wrote</button>
      {open && (
        <ul className="mt-2 space-y-2">
          {t.said.map((s) => (
            <li key={s.leadId} className="px-tile px-3.5 py-3">
              <p className="whitespace-pre-line [overflow-wrap:anywhere]">“{s.words}”</p>
              <p className="mt-1 text-xs text-muted-foreground">
                <button type="button" onClick={() => onPerson(s.leadId)} className="font-semibold text-primary hover:underline">{s.name}</button>, {fmtDay(s.at)}{s.meaning && MEANING[s.meaning] ? ` · ${MEANING[s.meaning].label}` : ""}
              </p>
            </li>
          ))}
          {t.people > t.said.length && <li className="text-xs text-muted-foreground">The newest {num(t.said.length)} of {num(t.people)}.</li>}
        </ul>
      )}
    </li>
  );
}

// ── the diary ──────────────────────────────────────────────────────────

const KINDS: Record<string, { label: string; kinds: Note["kind"][] }> = {
  all: { label: "Everything", kinds: [] },
  why: { label: "Reasons it found", kinds: ["WHY"] },
  did: { label: "What it changed", kinds: ["STRATEGY", "FIX"] },
  read: { label: "What it read", kinds: ["RESEARCH"] },
  view: { label: "Its Monday view", kinds: ["REVIEW", "REPORT"] },
  bad: { label: "Trouble", kinds: ["TROUBLE"] },
};

function Diary() {
  const [kind, setKind] = useState("all");
  const [page, setPage] = useState(0);
  const { data, error, loading, reload } = useLoad(() => adminSalesApi.diary(KINDS[kind].kinds, page), [kind, page]);
  return (
    <>
      <Choices label="Only" value={kind} onChange={(k) => { setKind(k); setPage(0); }} options={Object.entries(KINDS).map(([value, k]) => ({ value, label: k.label }))} />
      <Section title="Diary" sub="Everything it thought, read, changed and couldn't do, newest first. Nothing is taken out.">
        {error ? (
          <div className="p-4"><ErrorBox message={error} onRetry={reload} /></div>
        ) : !data ? (
          <Loading />
        ) : data.rows.length === 0 ? (
          <Empty>{kind === "all" ? "Nothing yet. It writes here every time it does something." : "Nothing of this kind yet."}</Empty>
        ) : (
          <div className={loading ? "opacity-60" : ""}>
            <ul className="divide-y">{data.rows.map((n) => <Entry key={n.id} n={n} />)}</ul>
            <Pager page={page} size={data.size} total={data.total} onPage={setPage} />
          </div>
        )}
      </Section>
    </>
  );
}
