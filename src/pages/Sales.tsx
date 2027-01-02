import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Copy, OctagonAlert, RefreshCw, Settings2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";

import { adminSalesApi, LEAD_STATUS, type Funnel, type Job, type Mode, type Note, type Score, type Talk, type Today } from "@/components/admin/api/adminSalesApi";
import { Btn, DayColumns, Empty, ErrorBox, fmtDate, fromNow, inputCls, Loading, num, usd, useLoad, useToast } from "@/components/admin/kit";
import { Page } from "@/components/admin/page";
import { PAGES } from "@/components/admin/pages";
import { Pill, Section, Stat } from "@/components/admin/primitives";
import { Choices } from "@/components/admin/strip";
import { SalesPeople, PersonDialog } from "./SalesPeople";
import { SalesLinkedin, SalesMails } from "./SalesMails";
import { AsksYou } from "./SalesQuestions";
import { SalesPrompts, SalesStrategies } from "./SalesWays";
import { SalesProblems } from "./SalesProblems";
import { SalesReport } from "./SalesReport";
import { SalesSetup } from "./SalesSetup";

/* THE SALES AGENT: what it does by itself, and everything the admin can see and change of it. */

export function Sales() {
  const today = useLoad(() => adminSalesApi.today(), []);
  const [params] = useSearchParams();
  const { reload } = today;
  // While something runs, and when another part was open meanwhile, the numbers are asked for again.
  const busy = (today.data?.running.length ?? 0) > 0;
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(reload, 4000);
    return () => clearInterval(t);
  }, [busy, reload]);
  const tab = params.get("tab") ?? "today";
  useEffect(() => {
    reload();
  }, [tab, reload]);

  const t = today.data;
  return (
    <Page
      page={PAGES.sales}
      side={
        t && (
          <>
            <ModePill mode={t.mode} paused={t.pausedUntil} />
            {tab !== "setup" && <Link to="/sales?tab=setup" className="px-btn px-btn--soft"><Settings2 className="h-3.5 w-3.5" aria-hidden /> Setup</Link>}
          </>
        )
      }
      marks={{
        today: { n: t?.asks.questions || null, alert: (t?.asks.questions ?? 0) > 0 },
        replies: { n: t?.asks.answers || null, alert: (t?.asks.answers ?? 0) > 0 },
        mails: { n: t?.asks.mails || null },
        linkedin: { n: t?.asks.linkedin || null },
        setup: { alert: (t?.missing.length ?? 0) > 0 },
      }}
      show={{
        today: <TodayPart load={today} />,
        replies: <Replies onChange={reload} />,
        people: <SalesPeople />,
        mails: <SalesMails onChange={reload} />,
        linkedin: <SalesLinkedin onChange={reload} />,
        problems: <SalesProblems />,
        strategies: <SalesStrategies />,
        prompts: <SalesPrompts />,
        report: <SalesReport />,
        setup: <SalesSetup onChange={reload} />,
      }}
    />
  );
}

const MODE: Record<Mode, string> = { OFF: "Off", ASK: "Asks you first", AUTO: "Works by itself" };

function ModePill({ mode, paused }: { mode: Mode; paused?: string | null }) {
  return <Pill tone={mode === "OFF" ? "muted" : paused ? "warn" : "ok"}>{mode !== "OFF" && paused ? "Resting" : MODE[mode]}</Pill>;
}

// ── today ──────────────────────────────────────────────────────────────

function TodayPart({ load }: { load: ReturnType<typeof useLoad<Today>> }) {
  const { data: t, error, reload } = load;
  const toast = useToast();
  const [, setParams] = useSearchParams();
  const [failed, setFailed] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  if (error && !t) return <ErrorBox message={error} onRetry={reload} />;
  if (!t) return <Loading label="Asking the agent…" />;

  const act = async (what: () => Promise<unknown>) => {
    setFailed(null);
    try {
      await what();
    } catch (e: any) {
      setFailed(e?.message || "That didn't work.");
    } finally {
      reload();
    }
  };
  const go = (tab: string) => setParams({ tab });
  const run = (j: Job) =>
    act(async () => {
      const r = await adminSalesApi.run(j);
      toast.show(r.started ? "Started. What it did shows up under Diary." : "It is doing that already.");
    });

  return (
    <>
      {toast.node}
      {t.missing.length > 0 && (
        <div className="px-note px-note--warn flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
          <span className="min-w-0 flex-1"><b className="font-semibold">Before it can start:</b> {t.missing.join(" ")}</span>
          <Btn tone="primary" onClick={() => go("setup")}>Open Setup</Btn>
        </div>
      )}
      {failed && <ErrorBox message={failed} />}
      <Section title="The goal" sub={t.honest}>
        <div className="space-y-4 p-4 sm:p-5">
          <Choices
            label="It works"
            value={t.mode}
            ask
            onChange={(m) => {
              if (saving) return;
              setSaving(true);
              act(() => adminSalesApi.save({ mode: m as Mode })).finally(() => setSaving(false));
            }}
            options={[
              { value: "OFF", label: "Off" },
              { value: "ASK", label: "Ask me before every mail" },
              { value: "AUTO", label: "By itself" },
            ]}
          />
          {t.pausedUntil && <p className="text-sm">It rests until {fmtDate(t.pausedUntil)}. {t.pausedWhy}</p>}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Stat label="Plans sold" value={num(t.goal.last30)} sub={`in 30 days, ${num(t.goal.today)} today`} />
            <Stat label="Mails today" value={`${num(t.sentToday)} of ${num(t.cap)}`} sub={t.slowUntil ? `held back until ${fmtDate(t.slowUntil, false)}` : "grows a little every week"} />
            <Stat label="Interested" value={num(t.last30.interested)} sub={`of ${num(t.last30.written)} written to in 30 days`} />
            <Stat label="Cost" value={usd(t.cost.last30)} sub={`in 30 days, ${usd(t.cost.today)} today${t.cost.freeLeft != null ? `. ${num(t.cost.freeLeft)} of ${num(t.cost.freeLimit ?? 0)} free AI questions left today` : t.cost.aiLeft == null ? "" : `. ${usd(Math.floor(t.cost.aiLeft * 100) / 100)} of AI credit left`}`} />
          </div>
        </div>
      </Section>

      <Scoreboard />

      {t.asks.questions > 0 && <AsksYou mode={t.mode} say={toast.show} onChange={reload} />}

      {t.asks.answers + t.asks.mails + t.asks.linkedin > 0 && (
        <Section title="Waits for you">
          <ul className="divide-y">
            <Ask n={t.asks.answers} what="wrote back and need your answer" one="person" many="people" onOpen={() => go("replies")} />
            <Ask n={t.asks.mails} what={t.mode === "AUTO" ? "you changed and haven't sent" : "to read before they go out"} one="mail" many="mails" onOpen={() => go("mails")} />
            <Ask n={t.asks.linkedin} what="to copy and send" one="LinkedIn message" many="LinkedIn messages" onOpen={() => go("linkedin")} />
          </ul>
        </Section>
      )}

      <Section title="What it sees" sub="The way from stranger to customer. The first thing that is wrong is what it works on.">
        <ul className="divide-y">
          {t.checks.map((c) => (
            <li key={c.place} className="flex items-start gap-3 px-4 py-3.5 text-sm sm:px-5">
              {c.level === "OK" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label="Fine" />
              ) : c.level === "WARN" ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-label="Costs results" />
              ) : (
                <OctagonAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-label="Stops it" />
              )}
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-semibold">{c.place} {c.yours && c.level !== "OK" && <Pill tone="warn">Needs you</Pill>}</p>
                <p className="mt-0.5 text-muted-foreground">{c.seen}</p>
                {c.done && <p className="mt-0.5">What it does: {c.done}</p>}
                {c.level !== "OK" && <Link to="/sales?tab=problems" className="mt-0.5 inline-block text-xs font-semibold text-primary hover:underline">Why, and what it changed</Link>}
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Mails and messages sent" sub="The last 30 days.">
        <div className="p-4 sm:p-5"><DayColumns byDay={Object.fromEntries(t.days.map((d) => [d.day, d.mails]))} what="messages" /></div>
      </Section>

      <Section
        title="Do it now"
        sub="It does all of this by itself while it is on. Press one when you don't want to wait."
        action={<Btn onClick={reload} aria-label="Refresh"><RefreshCw className="h-3.5 w-3.5" aria-hidden /> Refresh</Btn>}
      >
        <div className="flex flex-wrap gap-2 p-4 sm:p-5">
          {JOBS.map((j) => (
            <Btn key={j.job} busy={t.running.includes(j.job)} onClick={() => run(j.job)}>{j.label}</Btn>
          ))}
        </div>
      </Section>

      <Section title="Diary" sub="What it did and why, newest first." action={<Link to="/sales?tab=problems&show=diary" className="px-btn px-btn--soft">All of it</Link>}>
        {t.notes.length === 0 ? <Empty>Nothing yet. It writes here every time it does something.</Empty> : <ul className="divide-y">{t.notes.map((n) => <Entry key={n.id} n={n} />)}</ul>}
      </Section>
    </>
  );
}

const JOBS: { job: Job; label: string }[] = [
  { job: "MORNING", label: "Look at everything" },
  { job: "PEOPLE", label: "Look for people" },
  { job: "WRITE", label: "Write the next mails" },
  { job: "READ", label: "Read the mailbox" },
  { job: "RESEARCH", label: "Read the web" },
];

function Ask({ n, what, one, many, onOpen }: { n: number; what: string; one: string; many: string; onOpen: () => void }) {
  if (n === 0) return null;
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm sm:px-5">
      <span className="min-w-0 flex-1"><b className="font-semibold">{num(n)} {n === 1 ? one : many}</b> {what}</span>
      <Btn tone="primary" onClick={onOpen}>Open</Btn>
    </li>
  );
}

const NOTE_TONE: Partial<Record<Note["kind"], "ok" | "warn" | "bad" | "info">> = { TROUBLE: "bad", FIX: "warn", STRATEGY: "info", WHY: "info", RESEARCH: "info", REVIEW: "info" };
const NOTE_NAME: Record<Note["kind"], string> = {
  CHECKUP: "Morning", RESEARCH: "Research", STRATEGY: "Strategy", WHY: "Reason", FIX: "Put right", PEOPLE: "People", REPORT: "Report", REVIEW: "Its view", ADMIN: "Asked by you", TROUBLE: "Trouble",
};

export function Entry({ n }: { n: Note }) {
  const [open, setOpen] = useState(false);
  const long = (n.text?.length ?? 0) > 220 || (n.lines?.length ?? 0) > 2;
  return (
    <li className="px-4 py-3.5 text-sm sm:px-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Pill tone={NOTE_TONE[n.kind] ?? "muted"}>{NOTE_NAME[n.kind]}</Pill>
        <span className="min-w-0 flex-1 basis-48 font-semibold">{n.title}</span>
        <span className="text-xs text-muted-foreground" title={fmtDate(n.at)}>{fromNow(n.at)}</span>
      </div>
      {n.text && <p className="mt-1 whitespace-pre-line text-muted-foreground">{open || n.text.length <= 220 ? n.text : `${n.text.slice(0, 200)}…`}</p>}
      {n.lines && n.lines.length > 0 && (
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
          {(open ? n.lines : n.lines.slice(0, 2)).map((l) => <li key={l}>{l}</li>)}
        </ul>
      )}
      {long && <button type="button" onClick={() => setOpen((v) => !v)} className="mt-1 text-xs font-semibold text-primary hover:underline">{open ? "Less" : "More"}</button>}
    </li>
  );
}

// ── replies ────────────────────────────────────────────────────────────

function Replies({ onChange }: { onChange: () => void }) {
  const [show, setShow] = useState<"waiting" | "all">("waiting");
  const { data, error, loading, reload } = useLoad(() => adminSalesApi.talks(show === "waiting"), [show]);
  const [person, setPerson] = useState<string | null>(null);
  const toast = useToast();
  const changed = () => {
    reload();
    onChange();
  };
  return (
    <>
      {toast.node}
      <Choices label="Show" value={show} onChange={(v) => setShow(v as "waiting" | "all")} options={[{ value: "waiting", label: "Waiting for you" }, { value: "all", label: "Everyone who wrote" }]} />
      {error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : !data ? (
        <Loading />
      ) : data.length === 0 ? (
        <Section title="Replies"><Empty>{show === "waiting" ? "Nobody is waiting for your answer." : "Nobody has written back yet."}</Empty></Section>
      ) : (
        <div className={`space-y-4 ${loading ? "opacity-60" : ""}`}>
          {data.map((t) => <TalkCard key={t.theirs.mail.id + (t.draft?.id ?? "")} t={t} onDone={changed} say={toast.show} onPerson={() => setPerson(t.leadId)} />)}
        </div>
      )}
      {person && <PersonDialog id={person} onClose={() => setPerson(null)} onChange={changed} />}
    </>
  );
}

export const MEANING: Record<string, { label: string; tone: "ok" | "warn" | "muted" | "bad" | "info" }> = {
  INTERESTED: { label: "Interested", tone: "ok" }, QUESTION: { label: "Asks something", tone: "info" }, NOT_NOW: { label: "Not now", tone: "warn" },
  NO: { label: "Said no", tone: "muted" }, STOP: { label: "Never write again", tone: "bad" }, WRONG_PERSON: { label: "Wrong person", tone: "muted" }, OTHER: { label: "Not clear", tone: "warn" },
};

function TalkCard({ t, onDone, say, onPerson }: { t: Talk; onDone: () => void; say: (m: string) => void; onPerson: () => void }) {
  const m = t.theirs.mail;
  const [text, setText] = useState(t.draft?.body ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [old, setOld] = useState(false);
  const linkedin = m.channel === "LINKEDIN";
  const over = t.status === "STOPPED" || t.status === "NO" || t.status === "BOUNCED";
  const act = async (what: string, run: () => Promise<unknown>, done: string) => {
    setBusy(what);
    setFailed(null);
    try {
      await run();
      say(done);
      onDone();
    } catch (e: any) {
      setFailed(e?.message || "That didn't work.");
    } finally {
      setBusy(null);
    }
  };
  const meaning = m.meaning ? MEANING[m.meaning] : null;
  return (
    <Section
      title={<button type="button" onClick={onPerson} className="text-left hover:underline">{t.theirs.name || m.from || "Someone"}</button>}
      sub={[linkedin ? "LinkedIn" : m.channel === "WHATSAPP" ? `WhatsApp +${m.from}` : m.from, t.theirs.city, t.theirs.strategy && `written to with “${t.theirs.strategy}”`].filter(Boolean).join(" · ")}
      action={<>{meaning && <Pill tone={meaning.tone}>{meaning.label}</Pill>}{t.status && LEAD_STATUS[t.status].label !== meaning?.label && <Pill>{LEAD_STATUS[t.status].label}</Pill>}<span className="text-xs text-muted-foreground">{fromNow(m.createdAt)}</span></>}
    >
      <div className="space-y-3 p-4 text-sm sm:p-5">
        {t.before.length > 0 && (
          <button type="button" onClick={() => setOld((v) => !v)} className="text-xs font-semibold text-primary hover:underline">
            {old ? "Hide" : "Show"} what was written before ({num(t.before.length)})
          </button>
        )}
        {old && t.before.map((b) => <Said key={b.id} who={b.kind === "THEIRS" ? "They" : "We"} at={b.sentAt ?? b.createdAt} text={b.body ?? ""} />)}
        <Said who="They" at={m.createdAt} text={m.body ?? ""} strong />
        {m.needsYou && m.needsWhy && (
          <p className="px-note px-note--warn px-3.5 py-2.5">
            <b className="font-semibold">Why you:</b> {m.needsWhy}{" "}
            {m.askId && <Link to="/sales?tab=today" className="font-semibold text-primary hover:underline">Answer it once, for everyone who asks</Link>}
          </p>
        )}
        {t.draft?.state === "QUEUED" && <p className="text-muted-foreground">The answer below goes out by itself in a few minutes. Change it to send your own instead.</p>}
        {!over && (
          <>
            <textarea aria-label="Your answer" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write your answer" className={inputCls} />
            {failed && <ErrorBox message={failed} />}
            <div className="flex flex-wrap items-center gap-2">
              {linkedin ? (
                <>
                  <Btn tone="primary" onClick={() => copy(text).then(() => say("Copied. Send it on LinkedIn, then press “I answered”."))}><Copy className="h-3.5 w-3.5" aria-hidden /> Copy</Btn>
                  {t.theirs.linkedin && <a className="px-btn px-btn--soft" href={`https://www.${t.theirs.linkedin}`} target="_blank" rel="noreferrer">Open LinkedIn</a>}
                  <Btn busy={busy === "sent"} onClick={() => act("sent", async () => (t.draft && t.draft.body === text ? adminSalesApi.sentByHand(t.draft.id) : adminSalesApi.answer(m.id, text).then((a) => adminSalesApi.sentByHand(a.id))), "Noted.")}>I answered</Btn>
                </>
              ) : (
                <Btn tone="primary" busy={busy === "send"} disabled={!text.trim()} onClick={() => act("send", () => adminSalesApi.answer(m.id, text), "It goes out in the next minutes, between 8 in the morning and 9 at night.")}>Send this answer</Btn>
              )}
              {m.needsYou && <Btn busy={busy === "done"} onClick={() => act("done", () => adminSalesApi.done(m.id), "Done with it.")}>Nothing to answer</Btn>}
              {!linkedin && <span className="text-xs text-muted-foreground">Your name and their link are added under it.</span>}
            </div>
          </>
        )}
      </div>
    </Section>
  );
}

export function Said({ who, at, text, strong }: { who: string; at?: string | null; text: string; strong?: boolean }) {
  return (
    <div className={`px-tile px-4 py-3 text-sm ${strong ? "ring-1 ring-ring/40" : ""}`}>
      <p className="text-xs text-muted-foreground">{who} wrote, {fmtDate(at)}</p>
      <p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{text}</p>
    </div>
  );
}

/** Copies, also where the browser's own way is blocked. */
export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const t = document.createElement("textarea");
    t.value = text;
    document.body.appendChild(t);
    t.select();
    document.execCommand("copy");
    t.remove();
  }
}

/** Written to → interested → signed up → trial → paid, in one row of numbers. */
export function FunnelRow({ f }: { f: Funnel }) {
  const all: [string, number][] = [["Written to", f.written], ["Answered", f.answered], ["Interested", f.interested], ["Signed up", f.signedUp], ["Trial", f.trials], ["Paid", f.paid], ["Said stop", f.stopped], ["Came back", f.bounced]];
  return (
    <dl className="grid grid-cols-4 gap-2 sm:grid-cols-8">
      {all.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs leading-tight text-muted-foreground">{k}</dt>
          <dd className="mt-0.5 text-base font-semibold tabular-nums">{num(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

// ── its scoreboard ─────────────────────────────────────────────────────

const RANK_WORD = (r: string) => r.charAt(0) + r.slice(1).toLowerCase();

/** Today against the target, the week, and its rank this month. Only what the people it wrote to did counts. */
function Scoreboard() {
  const { data: s, error, reload, setData } = useLoad(() => adminSalesApi.score(), []);
  const [edit, setEdit] = useState(false);
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!s) return null;
  const need = Math.ceil(s.target * s.perSignup);
  return (
    <Section
      title="Its score"
      sub={`Only what the people it wrote to did. A sign-up is ${s.signupPoints} point, a purchase ${s.purchasePoints}, a visit through its link ${s.visitPoints}. The month is a season.`}
      action={<Btn onClick={() => setEdit((e) => !e)}>{edit ? "Close" : "Change the target"}</Btn>}
    >
      <div className="space-y-4 p-4 sm:p-5">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Stat label="Sign-ups today" value={`${num(s.today.signups)} of ${num(s.target)}`} sub={`${num(s.today.purchases)} purchases, ${num(s.today.visits)} opened its link`} />
          <Stat label="Points today" value={num(s.today.points)} sub={`yesterday ${num(s.yesterday.points)}${s.yesterday.hit ? ", target reached" : ""}`} />
          <Stat label="Rank this month" value={RANK_WORD(s.rank)} sub={s.next ? `${num(s.seasonPoints)} points, ${num(s.toNext)} to ${RANK_WORD(s.next)}` : `${num(s.seasonPoints)} points, the highest`} />
          <Stat label="Streak" value={`${num(s.streak)} days`} sub={`target reached on ${s.hitDays} of the last 7`} />
        </div>
        <p className="text-sm text-muted-foreground">
          {s.measured ? "So far one sign-up took" : "As a guess from usual numbers, one sign-up takes"} about {num(s.perSignup)} people written to, so {num(s.target)} a day needs about {num(need)} new people a day. One mailbox reaches about {num(Math.round(s.reach))}.
          {need > s.reach ? " The rest has to come from more people saying yes, or more mailboxes: the target never makes it send more or press harder." : ""}
        </p>
        {edit && <TargetForm s={s} onNew={(n) => { setData(n); setEdit(false); }} />}
      </div>
    </Section>
  );
}

function TargetForm({ s, onNew }: { s: Score; onNew: (s: Score) => void }) {
  const [v, setV] = useState({ signupTarget: s.target, signupPoints: s.signupPoints, purchasePoints: s.purchasePoints, visitPoints: s.visitPoints });
  const [raise, setRaise] = useState(s.raiseTarget);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const put = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.valueAsNumber });
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setFailed(null);
        try {
          onNew(await adminSalesApi.saveTarget({ ...v, raiseTarget: raise }));
        } catch (x: any) {
          setFailed(x?.message || "That didn't work.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <label className="text-xs font-semibold text-muted-foreground">Sign-ups a day<input type="number" min={0} max={1000} required value={v.signupTarget} onChange={put("signupTarget")} className={inputCls} /></label>
        <label className="text-xs font-semibold text-muted-foreground">Points for a sign-up<input type="number" min={0} max={100} required value={v.signupPoints} onChange={put("signupPoints")} className={inputCls} /></label>
        <label className="text-xs font-semibold text-muted-foreground">Points for a purchase<input type="number" min={0} max={100} required value={v.purchasePoints} onChange={put("purchasePoints")} className={inputCls} /></label>
        <label className="text-xs font-semibold text-muted-foreground">Points for a visit<input type="number" min={0} max={100} required value={v.visitPoints} onChange={put("visitPoints")} className={inputCls} /></label>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={raise} onChange={(e) => setRaise(e.target.checked)} /> Raise the target by one after it is reached on 5 of 7 days</label>
      {failed && <ErrorBox message={failed} />}
      <Btn type="submit" tone="primary" busy={busy}>Save</Btn>
    </form>
  );
}
