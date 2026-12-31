import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { CountryPill, Pill, Section, Stat } from "@/components/admin/primitives";
import {
  adminGrowthApi, type HomeList, type HomePeriod, type HomePerson, type HomeSource, type Overview, type VisitorRow,
} from "@/components/admin/api/adminGrowthApi";
import { Bars, type Col, countryName, DataTable, DayColumns, ErrorBox, fmtDate, fmtDay, fromNow, HourColumns, Loading, money, num, useLoad } from "@/components/admin/kit";
import { Choices } from "@/components/admin/strip";
import { sums } from "./WhoDidWhat";

/** now and before go after a thing's name: "Sign-ups today", "Visitors yesterday". */
const PERIODS: { value: HomePeriod; label: string; now: string; before: string }[] = [
  { value: "today", label: "Today", now: "today", before: "yesterday" },
  { value: "yesterday", label: "Yesterday", now: "yesterday", before: "the day before" },
  { value: "week", label: "Last 7 days", now: "in 7 days", before: "the 7 days before" },
  { value: "month", label: "Last 30 days", now: "in 30 days", before: "the 30 days before" },
  { value: "quarter", label: "Last 90 days", now: "in 90 days", before: "the 90 days before" },
  { value: "year", label: "Last year", now: "in a year", before: "the year before" },
];

type ListId = "visitors" | "visitorsBefore" | HomeList;

const LISTS: { id: ListId; label: string; what: string; empty: string }[] = [
  { id: "visitors", label: "Visitors", what: "Different people who opened the website. We count them without a name, so names start at the sign-up.", empty: "Nobody opened the website." },
  { id: "visitorsBefore", label: "Visitors", what: "Different people who opened the website. We count them without a name, so names start at the sign-up.", empty: "Nobody opened the website." },
  { id: "signups", label: "Sign-ups", what: "New accounts, and how far each person has got since.", empty: "Nobody signed up." },
  { id: "referrals", label: "Referrals", what: "People who joined with a friend's invite link, and who invited them.", empty: "Nobody joined with a friend's link." },
  { id: "purchases", label: "Purchases", what: "Real payments. Test payments and full refunds are left out.", empty: "Nobody bought anything." },
  { id: "trials", label: "7-day trials", what: "People who got the 7-day free trial.", empty: "No trial started." },
];

/** "15%"; null when it would say nothing: nobody to start with, or people who came on another day. */
function share(part: number, whole: number) {
  if (whole <= 0 || part > whole) return null;
  const p = (part / whole) * 100;
  return `${p > 0 && p < 1 ? p.toFixed(1) : Math.round(p)}%`;
}

function howLong(minutes?: number | null) {
  if (minutes === null || minutes === undefined) return "—";
  if (minutes < 1) return "Under a minute";
  const [n, unit] = minutes < 90 ? [minutes, "minute"] : minutes < 2880 ? [Math.round(minutes / 60), "hour"] : [Math.round(minutes / 1440), "day"];
  return `${num(n)} ${unit}${n === 1 ? "" : "s"}`;
}

/**
 * What Home opens on: visitors, sign-ups, referrals, purchases and trials beside
 * the period before. Any number opens the people behind it. Under it: where they
 * came from, how far they get, and how they behave.
 */
export function Visitors() {
  const [period, setPeriod] = useState<HomePeriod>("today");
  const [open, setOpen] = useState<{ list: ListId; source?: HomeSource }>({ list: "visitors" });
  const { data: o, error, loading, reload } = useLoad(() => adminGrowthApi.overview(period), [period]);
  const details = useRef<HTMLDivElement>(null);

  /** From a number further down: the list is above it, so the page goes there. */
  const show = (list: ListId, source: HomeSource) => {
    setOpen({ list, source });
    requestAnimationFrame(() => {
      details.current?.scrollIntoView({ block: "start" });
      details.current?.focus({ preventScroll: true });
    });
  };

  return (
    <>
      <Choices
        label="Show"
        value={period}
        onChange={(v) => {
          setPeriod(v as HomePeriod);
          setOpen((now) => ({ list: now.list }));
        }}
        options={PERIODS.map(({ value, label }) => ({ value, label }))}
      />
      {error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : !o ? (
        <Loading label="Loading the numbers…" />
      ) : (
        <div className={`space-y-4 transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading}>
          <Numbers o={o} open={open.list} onOpen={(list) => setOpen({ list })} />
          <div ref={details} tabIndex={-1} className="scroll-mt-36 outline-none md:scroll-mt-20">
            <Details key={`${open.list}-${open.source?.key}-${o.period}`} o={o} list={open.list} source={open.source} onAll={() => setOpen({ list: open.list })} />
          </div>
          <Steps o={o} />
          <Sources o={o} onOpen={show} />
          <Behaviour o={o} />
        </div>
      )}
    </>
  );
}

const words = (o: Overview) => PERIODS.find((p) => p.value === o.period)!;
const titleOf = (o: Overview, list: ListId) => {
  const { now, before } = words(o);
  const name = LISTS.find((l) => l.id === list)!.label;
  return `${name} ${list === "visitorsBefore" ? before : now}`;
};

// ── the numbers ────────────────────────────────────────────────────────

function Numbers({ o, open, onOpen }: { o: Overview; open: ListId; onOpen: (l: ListId) => void }) {
  const { before } = words(o);
  const was = (n?: number | null) => (n === null || n === undefined ? "" : `${before}: ${num(n)}`);
  const sub: Record<ListId, string> = {
    visitors: o.numbers.visitors.now ? `${num(o.behaviour.newVisitors)} new, ${num(o.behaviour.backVisitors)} came back` : "nobody yet",
    visitorsBefore: o.numbers.visitors.before === null || o.numbers.visitors.before === undefined ? "not counted then" : "",
    signups: was(o.numbers.signups.before),
    referrals: was(o.numbers.referrals.before),
    purchases: [sums(o.money), was(o.numbers.purchases.before)].filter(Boolean).join(" · "),
    trials: was(o.numbers.trials.before),
  };
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-6" role="group" aria-label="Press a number to see who and when">
      {LISTS.map(({ id }) => {
        const n = id === "visitors" ? o.numbers.visitors.now : id === "visitorsBefore" ? o.numbers.visitors.before : o.numbers[id].now;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={open === id}
            data-number={id}
            onClick={() => onOpen(id)}
            className={`px-card flex flex-col p-4 text-left transition-shadow hover:shadow-md ${open === id ? "ring-2 ring-primary" : ""}`}
          >
            <span className="text-sm font-medium leading-snug text-muted-foreground">{titleOf(o, id)}</span>
            <span className="mt-auto pt-1 text-3xl font-semibold tabular-nums tracking-[-0.03em]">{n === null || n === undefined ? "—" : num(n)}</span>
            <span className="min-h-4 text-xs text-muted-foreground first-letter:uppercase">{sub[id]}</span>
          </button>
        );
      })}
    </div>
  );
}

// ── who and when ───────────────────────────────────────────────────────

/** An address too long for its column goes on to a new line at the @. */
const Email = ({ of }: { of: string }) => {
  const at = of.lastIndexOf("@");
  return at < 0 ? <>{of}</> : <>{of.slice(0, at)}<wbr />{of.slice(at)}</>;
};

/** A person's page in the admin, or their name when the account is gone. */
function Who({ id, email }: { id?: string | null; email?: string | null }) {
  if (!email) return <>—</>;
  if (!id || email.startsWith("(")) return <span className="text-muted-foreground">{email}</span>;
  return <Link to={`/users/${encodeURIComponent(id)}`} className="break-words font-semibold hover:underline"><Email of={email} /></Link>;
}

const Small = ({ children }: { children: React.ReactNode }) => <span className="block text-xs text-muted-foreground">{children}</span>;

const When = ({ at }: { at?: string | null }) => (
  <>
    <span className="whitespace-nowrap">{fmtDate(at)}</span>
    <Small>{fromNow(at)}</Small>
  </>
);

const cameFrom: Col<HomePerson> = {
  label: "Came from",
  cell: (r) => (
    <>
      {r.from || "Not known"}
      {r.heardFrom && <Small>Told us: {r.heardFrom}</Small>}
      {r.invitedBy && <Small>Invited by <Email of={r.invitedBy} /></Small>}
    </>
  ),
};
const who: Col<HomePerson> = { label: "Who", lead: true, cell: (r) => <Who id={r.userId} email={r.email} /> };
const country: Col<HomePerson> = {
  label: "Country",
  cell: (r) => (
    <>
      <CountryPill c={r.country} />
      {r.device && <Small>{r.device}</Small>}
    </>
  ),
};
const used: Col<HomePerson> = { label: "Used so far", cell: (r) => (r.did.length ? r.did.join(", ") : "Nothing yet") };

const PERSON_COLS: Record<HomeList, Col<HomePerson>[]> = {
  signups: [who, { label: "Signed up", cell: (r) => <When at={r.at} /> }, cameFrom, { label: "How far", cell: (r) => r.note || "—" }, used, country],
  referrals: [
    { ...who, label: "Friend who joined" },
    { label: "Joined", cell: (r) => <When at={r.at} /> },
    { label: "Invited by", cell: (r) => <Who id={r.invitedById} email={r.invitedBy} /> },
    { label: "Does it count", cell: (r) => r.note || "—" },
    country,
  ],
  purchases: [
    who,
    { label: "Paid", cell: (r) => <When at={r.at} /> },
    { label: "Amount", right: true, cell: (r) => <span className="font-semibold">{money(r.amountMinor, r.currency)}</span> },
    { label: "Bought", cell: (r) => r.note || "—" },
    cameFrom,
    { label: "Signed up", cell: (r) => (r.joinedAt ? <>{fmtDay(r.joinedAt)}<Small>{after(r.joinedAt, r.at)}</Small></> : "—") },
    country,
  ],
  trials: [
    who,
    { label: "Started", cell: (r) => <When at={r.at} /> },
    { label: "Ends", cell: (r) => <><span className="whitespace-nowrap">{fmtDate(r.trialEndsAt)}</span><Small>{r.note}</Small></> },
    cameFrom,
    used,
    country,
  ],
};

/** "paid 3 days later". */
function after(joined: string, at?: string | null) {
  const minutes = at ? (new Date(at).getTime() - new Date(joined).getTime()) / 60000 : -1;
  return minutes < 0 ? "" : `paid ${howLong(Math.round(minutes)).toLowerCase()} later`;
}

const VISITOR_COLS: Col<VisitorRow>[] = [
  {
    label: "Visitor",
    lead: true,
    cell: (v) => (
      <span className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{v.name}</span>
        <Pill tone={v.back ? "info" : "ok"}>{v.back ? "Came back" : "New"}</Pill>
      </span>
    ),
  },
  { label: "Came at", cell: (v) => <When at={v.at} /> },
  { label: "Came from", cell: (v) => <>{v.from}{v.campaign && <Small>Campaign: {v.campaign}</Small>}</> },
  {
    label: "Country",
    cell: (v) =>
      v.country || v.device ? (
        <>
          {v.country && <CountryPill c={v.country} />}
          {v.device && <Small>{v.device}</Small>}
        </>
      ) : (
        "—"
      ),
  },
  { label: "First page", cell: (v) => (v.page === "/" ? "Home page" : v.page || "—") },
  {
    label: "Opened it",
    cell: (v) => (
      <>
        {v.times === 1 ? "Once" : `${num(v.times)} times`}
        {v.days > 1 && ` on ${num(v.days)} days`}
        {v.lastAt !== v.at && <Small>last {fmtDate(v.lastAt)}</Small>}
      </>
    ),
  },
];

function Details({ o, list, source, onAll }: { o: Overview; list: ListId; source?: HomeSource; onAll: () => void }) {
  const info = LISTS.find((l) => l.id === list)!;
  const empty = list === "visitorsBefore" && (o.numbers.visitors.before ?? null) === null
    ? `Visitors weren't counted yet${o.countingSince ? `. Counting started on ${fmtDay(o.countingSince)}` : ""}.`
    : info.empty;
  const visitors = list === "visitors" ? o.visitors : list === "visitorsBefore" ? o.visitorsBefore : null;
  const people = visitors ? [] : o.lists[list as HomeList];
  const total = list === "visitors" ? o.numbers.visitors.now : list === "visitorsBefore" ? o.numbers.visitors.before ?? 0 : o.numbers[list as HomeList].now;
  const cut = total > (visitors ?? people).length;
  return (
    <Section
      title={titleOf(o, list)}
      sub={info.what + (cut ? ` The newest ${num((visitors ?? people).length)} are listed.` : "")}
      action={
        source && (
          <button type="button" onClick={onAll} className="px-btn px-btn--soft" data-source-filter>
            From: {source.name} <X className="h-3.5 w-3.5" aria-label="show all" />
          </button>
        )
      }
    >
      <div data-details={list}>
        {visitors ? (
          <DataTable
            cols={VISITOR_COLS}
            rows={source ? visitors.filter((v) => v.sources.includes(source.key)) : visitors}
            keyOf={(v, i) => v.name + i}
            empty={empty}
            what="visitors"
            step={10}
          />
        ) : (
          <DataTable
            cols={PERSON_COLS[list as HomeList]}
            rows={source ? people.filter((p) => p.source === source.key) : people}
            keyOf={(p, i) => `${p.userId}-${i}`}
            empty={empty}
            what="lines"
            step={10}
          />
        )}
      </div>
    </Section>
  );
}

// ── how far they get ───────────────────────────────────────────────────

function Steps({ o }: { o: Overview }) {
  const s = o.steps;
  const rate = share(s.signedUp, s.visitors);
  const late = new Date(s.since) > new Date(o.from);
  return (
    <Section title="From visit to paying" sub="How many visitors sign up, and how far the new people get.">
      <div className="grid gap-6 p-4 sm:p-5 lg:grid-cols-2 lg:gap-10" data-steps>
        <div>
          <p className="mb-3 text-sm">
            <b className="text-2xl font-semibold tracking-[-0.03em]">{rate ?? "—"}</b>{" "}
            <span className="text-muted-foreground">of visitors signed up</span>
          </p>
          <StepBars whole={Math.max(s.visitors, s.signedUp)} rows={[["Visitors", s.visitors, null], ["Signed up", s.signedUp, rate]]} />
          <p className="mt-3 text-xs text-muted-foreground">
            {late && o.countingSince && <>Visitors are counted since {fmtDay(o.countingSince)}, so sign-ups before that are left out here. </>}
            Someone can visit on one day and sign up on another.
          </p>
        </div>
        <div>
          <p className="mb-3 text-sm">
            <b className="text-2xl font-semibold tracking-[-0.03em]">{num(s.people)}</b>{" "}
            <span className="text-muted-foreground">{s.people === 1 ? "person" : "people"} signed up {words(o).now}. So far:</span>
          </p>
          <StepBars
            whole={s.people}
            rows={(
              [
                ["Finished the profile", s.profile],
                ["Got the 7-day trial", s.trial],
                ["Used something", s.used],
                ["Paid", s.paid],
              ] as [string, number][]
            ).map(([k, n]) => [k, n, share(n, s.people)])}
          />
          {s.unfinished > 0 && (
            <p className="mt-3 text-xs text-muted-foreground">
              {num(s.unfinished)} more asked for an email code and never entered it.{" "}
              <Link to="/?tab=did" className="font-semibold text-primary hover:underline">Who did what</Link> lists them.
            </p>
          )}
        </div>
      </div>
    </Section>
  );
}

function StepBars({ rows, whole }: { rows: [string, number, string | null][]; whole: number }) {
  return (
    <ul className="space-y-2.5">
      {rows.map(([k, n, p]) => (
        <li key={k} className="text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span>{k}</span>
            <span className="tabular-nums"><b className="font-semibold">{num(n)}</b>{p && <span className="text-muted-foreground"> · {p}</span>}</span>
          </div>
          <span className="px-meter mt-1 !h-2.5"><span style={{ width: `${whole > 0 ? (n / whole) * 100 : 0}%` }} /></span>
        </li>
      ))}
    </ul>
  );
}

// ── where they came from ───────────────────────────────────────────────

function Sources({ o, onOpen }: { o: Overview; onOpen: (l: ListId, s: HomeSource) => void }) {
  const cell = (list: ListId, n: (s: HomeSource) => number) => (s: HomeSource) =>
    n(s) > 0 ? (
      <button
        type="button"
        onClick={() => onOpen(list, s)}
        aria-label={`${num(n(s))}: see the ${LISTS.find((l) => l.id === list)!.label.toLowerCase()} from ${s.name}`}
        className="-my-1 min-h-8 min-w-8 rounded-lg px-2 font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:bg-accent hover:decoration-primary"
      >
        {num(n(s))}
      </button>
    ) : (
      <span className="px-2 text-muted-foreground">{s.key === "UNKNOWN" && list === "visitors" ? "—" : 0}</span>
    );
  return (
    <Section title="Where they came from" sub="Press a number to see who and when.">
      <DataTable<HomeSource>
        rows={o.sources}
        keyOf={(s) => s.key}
        empty="Nobody came in this period."
        what="places"
        cols={[
          { label: "Came from", lead: true, cell: (s) => <span className="font-semibold">{s.name}</span> },
          { label: "Visitors", right: true, cell: cell("visitors", (s) => s.visitors) },
          { label: "Signed up", right: true, cell: cell("signups", (s) => s.signups) },
          { label: "Visitors who sign up", right: true, cell: (s) => share(s.signups, s.visitors) ?? "—" },
          { label: "7-day trials", right: true, cell: cell("trials", (s) => s.trials) },
          { label: "Purchases", right: true, cell: cell("purchases", (s) => s.purchases) },
          { label: "Money", right: true, cell: (s) => sums(s.money) || "—" },
        ]}
      />
      <p className="border-t px-4 py-3 text-xs text-muted-foreground sm:px-5">
        One person counts once in each row. Someone who came in two ways is in both, so the rows can add up to more than the total.
      </p>
    </Section>
  );
}

// ── how they behave ────────────────────────────────────────────────────

function Behaviour({ o }: { o: Overview }) {
  const b = o.behaviour;
  const visitors = o.numbers.visitors.now;
  const people = o.steps.people;
  const oneDay = Object.keys(b.visitorsByDay).length === 1;
  const busiest = b.hours.indexOf(Math.max(...b.hours));
  const middle = (n: number, what: string) => (n === 0 ? `nobody ${what} ${words(o).now}` : n === 1 ? "one person" : `half of ${num(n)} people were faster`);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-behaviour>
        <Stat label="Came back" value={share(b.backVisitors, visitors) ?? "—"} sub={visitors ? `${num(b.backVisitors)} of ${num(visitors)} visitors had been here before` : "no visitors"} />
        <Stat label="Busiest hour" value={visitors ? `${String(busiest).padStart(2, "0")}:00` : "—"} sub={visitors ? "on your clock" : "no visitors"} />
        <Stat label="Sign-up to trial" value={howLong(b.waits.toTrial)} sub={middle(b.waits.trials, "started it")} />
        <Stat label="Sign-up to first payment" value={howLong(b.waits.toPay)} sub={middle(b.waits.payers, "paid for the first time")} />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {visitors > 0 && (
          <Section title="When visitors come" sub="The hour of the day, on your clock.">
            <div className="p-4 sm:p-5"><HourColumns hours={b.hours} what="visits" /></div>
          </Section>
        )}
        {!oneDay && (
          <Section title="Visitors each day" sub="Someone who came on two days is in both.">
            <div className="p-4 sm:p-5"><DayColumns byDay={b.visitorsByDay} what="daily visitors" /></div>
          </Section>
        )}
        {!oneDay && (
          <Section title="Sign-ups each day">
            <div className="p-4 sm:p-5"><DayColumns byDay={b.signupsByDay} what="sign-ups" /></div>
          </Section>
        )}
        <Named title="Where visitors are" sub="The country their device's clock is set to." data={b.visitorCountries} name={countryName} />
        <Named title="What visitors use" sub="Phone or computer." data={b.visitorDevices} />
        <Named title="What new people used" sub={`Of the ${num(people)} who signed up. One person can use several.`} data={b.used} />
        <Named title="First page they opened" data={b.pages} name={(p) => (p === "/" ? "Home page" : p)} />
        <Named title="How they say they heard about us" sub="Their own answer in the profile." data={b.heard} />
        <Named title="Signed up on" data={b.devices} />
        <Named title="Countries of new people" data={b.countries} name={countryName} />
        <Named title="Other sites that sent people" data={b.sites} />
        <Named title="Campaigns" sub="From utm_campaign in the link." data={b.campaigns} />
      </div>
    </>
  );
}

/** Nothing at all when there is nothing to show. */
function Named({ title, sub, data, name = (k) => k }: { title: string; sub?: string; data?: Record<string, number>; name?: (k: string) => string }) {
  if (!data || Object.keys(data).length === 0) return null;
  return (
    <Section title={title} sub={sub}>
      <div className="p-4 sm:p-5"><Bars data={data} name={name} /></div>
    </Section>
  );
}
