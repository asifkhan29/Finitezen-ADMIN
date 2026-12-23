import { useState } from "react";
import { Link } from "react-router-dom";
import { Section, Stat, Td, Th } from "@/components/admin/primitives";
import { type SpendDayLine, type SpendService, type SpendUser, type SpendView } from "@/components/admin/api/adminApi";
import { type Col, DataTable, DAYS_OPTIONS, Empty, ErrorBox, fmtDay, Loading, num, Toolbar } from "@/components/admin/kit";
import { Choices } from "@/components/admin/strip";

/* WHAT IT COSTS US: AI tokens, searches, interview voice and mailboxes,
   counted as the app runs, at the prices under "Prices we pay". Estimates: the
   providers' invoices are the bill. Four parts of the Money page (Money.tsx),
   which loads the report once and hands it to each. */

// ── numbers ────────────────────────────────────────────────────────────

/** Dollars, with enough decimals that a cent-or-less cost still reads: $12.40, $0.084, $0.0012. */
function usd(v?: number | null) {
  const x = v ?? 0;
  const a = Math.abs(x);
  if (a === 0) return "$0";
  if (a >= 1) return `$${x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (a < 0.000001) return "<$0.000001";
  const decimals = Math.min(6, Math.max(2, 1 - Math.floor(Math.log10(a))));
  return `$${x.toFixed(decimals)}`;
}

const compactFmt = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
/** 1.2M, 45K, 830. */
const compact = (n?: number | null) => compactFmt.format(n ?? 0);

/** How much of a service was used, in its own unit. */
function used(s: SpendService) {
  switch (s.unit) {
    case "searches":
      return `${num(s.units)} ${s.units === 1 ? "search" : "searches"}`;
    case "texts":
      return `${num(s.units)} texts read`;
    case "seconds":
      return `${(s.units / 60).toLocaleString("en-US", { maximumFractionDigits: 1 })} minutes listened`;
    case "characters":
      return `${num(s.units)} characters spoken`;
    default:
      return `${num(s.calls)} AI requests`;
  }
}

// ── the day chart ──────────────────────────────────────────────────────

/* Three series, stacked AI (bottom), search, voice. Colours come from
   --spend-ai / --spend-search / --spend-voice (styles.css), checked for colour
   blindness and contrast in both themes; in light mode two sit below 3:1 on
   white, so the legend carries the totals and the table view has every value. */
const SERIES = [
  { key: "aiUsd", label: "AI", color: "var(--spend-ai)" },
  { key: "searchUsd", label: "Search", color: "var(--spend-search)" },
  { key: "voiceUsd", label: "Interview voice", color: "var(--spend-voice)" },
] as const;

function Swatch({ color }: { color: string }) {
  return <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />;
}

function DayChart({ days }: { days: SpendDayLine[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(0, ...days.map((d) => d.totalUsd));
  const totals = SERIES.map((s) => days.reduce((sum, d) => sum + d[s.key], 0));
  const h = hover == null ? null : days[hover];

  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-label="Legend">
        {SERIES.map((s, i) => (
          <li key={s.key} className="inline-flex items-center gap-1.5">
            <Swatch color={s.color} />
            <span className="text-muted-foreground">{s.label}</span>
            <span className="font-medium tabular-nums">{usd(totals[i])}</span>
          </li>
        ))}
      </ul>

      {max === 0 ? (
        <Empty>Nothing spent in this period.</Empty>
      ) : (
        <div className="relative">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="tabular-nums">{usd(max)}</span>
            <span className="h-px flex-1 border-t border-dashed border-border" />
          </div>
          <div className="relative flex h-48 items-end gap-[2px] border-b border-border" onMouseLeave={() => setHover(null)}>
            {days.map((d, i) => {
              const parts = SERIES.map((s) => ({ ...s, v: d[s.key] })).filter((p) => p.v > 0);
              return (
                <button
                  key={d.day}
                  type="button"
                  className="group flex h-full min-w-0 flex-1 cursor-default flex-col-reverse items-center gap-[2px] rounded-t-[4px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`${fmtDay(d.day)}: ${usd(d.totalUsd)} - AI ${usd(d.aiUsd)}, search ${usd(d.searchUsd)}, voice ${usd(d.voiceUsd)}`}
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                >
                  {parts.map((p, j) => (
                    <span
                      key={p.key}
                      className={`block w-full max-w-6 shrink-0 ${j === parts.length - 1 ? "rounded-t-[4px]" : ""} ${hover != null && hover !== i ? "opacity-60" : ""}`}
                      style={{ height: `max(2px, calc(${(p.v / max) * 100}% - ${2 * (parts.length - 1) / parts.length}px))`, background: p.color }}
                    />
                  ))}
                </button>
              );
            })}
          </div>
          <div className="mt-1 flex justify-between text-xs text-muted-foreground">
            <span>{fmtDay(days[0].day)}</span>
            <span>{fmtDay(days[days.length - 1].day)}</span>
          </div>

          {h && hover != null && (
            <div
              role="tooltip"
              className="pointer-events-none absolute top-0 z-10 w-48 rounded-2xl border bg-popover p-3 text-xs text-popover-foreground shadow-lg"
              style={hover < days.length / 2
                ? { left: `calc(${((hover + 1) / days.length) * 100}% + 6px)` }
                : { right: `calc(${((days.length - hover) / days.length) * 100}% + 6px)` }}
            >
              <div className="mb-1.5 font-medium">{fmtDay(h.day)}</div>
              {SERIES.map((s) => (
                <div key={s.key} className="flex items-center gap-1.5">
                  <Swatch color={s.color} />
                  <span className="flex-1 text-muted-foreground">{s.label}</span>
                  <span className="tabular-nums">{usd(h[s.key])}</span>
                </div>
              ))}
              <div className="mt-1.5 flex justify-between border-t pt-1.5 font-medium">
                <span>Total</span>
                <span className="tabular-nums">{usd(h.totalUsd)}</span>
              </div>
            </div>
          )}
        </div>
      )}

      <details className="text-xs">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Show as a table</summary>
        <div className="mt-2 max-h-72 overflow-auto rounded-xl border">
          <table className="w-full">
            <thead className="sticky top-0 bg-muted text-muted-foreground">
              <tr><Th>Day</Th><Th className="text-right">AI</Th><Th className="text-right">Search</Th><Th className="text-right">Voice</Th><Th className="text-right">Total</Th></tr>
            </thead>
            <tbody className="divide-y tabular-nums">
              {[...days].reverse().map((d) => (
                <tr key={d.day}>
                  <Td className="py-1.5">{fmtDay(d.day)}</Td>
                  <Td className="py-1.5 text-right">{usd(d.aiUsd)}</Td>
                  <Td className="py-1.5 text-right">{usd(d.searchUsd)}</Td>
                  <Td className="py-1.5 text-right">{usd(d.voiceUsd)}</Td>
                  <Td className="py-1.5 text-right font-medium">{usd(d.totalUsd)}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

// ── the four parts ─────────────────────────────────────────────────────

export type SpendProps = {
  days: string;
  setDays: (d: string) => void;
  data: SpendView | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
};

/** The period on top, then the part, or that it is loading or couldn't be loaded. */
function Report({ days, setDays, data, error, loading, reload, more, children }: SpendProps & { more?: React.ReactNode; children: (d: SpendView) => React.ReactNode }) {
  return (
    <>
      <Toolbar>
        <Choices label="Show" value={days} onChange={setDays} options={DAYS_OPTIONS} />
        {more}
      </Toolbar>
      {error && <ErrorBox message={`Couldn't load our costs. ${error}`} onRetry={reload} />}
      {!data ? (
        loading && <Loading label="Loading our costs…" />
      ) : (
        <div className={`space-y-4 transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading}>
          {data.since == null ? (
            <p className="px-tile px-4 py-3 text-sm text-muted-foreground">
              Nothing has been counted yet. Costs are counted from the moment this version runs, and show here within a minute.
            </p>
          ) : data.since > data.from ? (
            <p className="px-1 text-xs text-muted-foreground">Counting started on {fmtDay(data.since)}; days before then show nothing.</p>
          ) : null}
          {children(data)}
        </div>
      )}
    </>
  );
}

/** What it costs to run the app: three totals, and either the days or the services. */
export function Costs(props: SpendProps) {
  const [view, setView] = useState("days");
  return (
    <Report
      {...props}
      more={
        <Choices
          label="See"
          value={view}
          onChange={setView}
          options={[
            { value: "days", label: "Day by day" },
            { value: "services", label: "What it goes on" },
          ]}
        />
      }
    >
      {(data) => (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
            <Stat label={`Last ${data.days} days`} value={usd(data.totals.totalUsd)} sub="AI, searches and interview voice" />
            <Stat label="This month so far" value={usd(data.thisMonthUsd)} sub={`About ${usd(data.monthEstimateUsd)} by the end of it, with mailboxes`} />
            <Stat label="Mailboxes, each month" value={usd(data.nylas.monthUsd)} sub={`${num(data.nylas.mailboxes)} ${data.nylas.mailboxes === 1 ? "mailbox" : "mailboxes"} connected`} />
          </div>
          {view === "days" ? (
            <Section title="What each day cost">
              <div className="p-4 sm:p-5"><DayChart days={data.byDay} /></div>
            </Section>
          ) : (
            <Section title="What it goes on"><Services services={data.services} /></Section>
          )}
        </>
      )}
    </Report>
  );
}

function Services({ services }: { services: SpendService[] }) {
  if (services.length === 0) return <Empty>Nothing used in this period.</Empty>;
  const max = Math.max(...services.map((s) => s.costUsd), 0);
  return (
    <ul className="space-y-4 p-4 sm:p-5">
      {services.map((s) => (
        <li key={`${s.service}-${s.unit ?? ""}`} className="text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span><span className="font-semibold">{s.label}</span> <span className="text-xs text-muted-foreground">{used(s)}</span></span>
            <span className="font-semibold tabular-nums">{usd(s.costUsd)}</span>
          </div>
          <span className="px-meter mt-1.5"><span style={{ width: `${max > 0 ? Math.max(1, (s.costUsd / max) * 100) : 0}%` }} /></span>
        </li>
      ))}
    </ul>
  );
}

/** What the AI was asked to do, and what each kind costs. */
export function AiCosts(props: SpendProps) {
  return (
    <Report {...props}>
      {(data) => (
        <Section title="What the AI was used for">
          <DataTable
            rows={data.aiByPurpose.map((a) => {
              const [tier, ...rest] = a.item.split(" | ");
              return { ...a, tier, prompt: rest.join(" | ") };
            })}
            keyOf={(a) => a.item}
            empty="The AI wasn't used in this period."
            what="uses"
            cols={[
              {
                label: "What for",
                lead: true,
                cell: (a) => (
                  <>
                    <div className="break-words font-semibold" title={a.item}>{a.prompt || a.tier}</div>
                    {a.prompt && <div className="text-xs text-muted-foreground">{a.tier}</div>}
                  </>
                ),
              },
              { label: "Times", right: true, cell: (a) => num(a.calls) },
              { label: "Tokens in", right: true, tech: true, cell: (a) => compact(a.inTokens) },
              { label: "Tokens out", right: true, tech: true, cell: (a) => compact(a.outTokens) },
              { label: "Each time", right: true, cell: (a) => usd(a.calls ? a.costUsd / a.calls : 0) },
              { label: "In all", right: true, cell: (a) => <span className="font-semibold">{usd(a.costUsd)}</span> },
            ]}
          />
        </Section>
      )}
    </Report>
  );
}

const none = <span className="text-muted-foreground">—</span>;

const COST_COLS: Col<SpendUser>[] = [
  {
    label: "Person",
    lead: true,
    cell: (u) => (
      <>
        {u.userId ? (
          <Link to={`/users/${u.userId}`} className="break-words font-semibold hover:underline">{u.email ?? u.username ?? u.userId}</Link>
        ) : (
          <span className="font-semibold">No account</span>
        )}
        <div className="text-xs text-muted-foreground">
          {u.userId ? (u.email ? u.plan ?? "" : "Account deleted") : "Background work, sign-in pages"}
        </div>
      </>
    ),
  },
  { label: "In all", right: true, cell: (u) => <span className="font-semibold">{usd(u.totalUsd)}</span> },
  {
    label: "AI",
    right: true,
    cell: (u) => (
      <>
        {usd(u.aiUsd)}
        <div className="text-xs text-muted-foreground">{num(u.aiCalls)} requests</div>
      </>
    ),
  },
  {
    label: "Searches",
    right: true,
    cell: (u) =>
      u.searches > 0 || u.searchUsd > 0 ? (
        <>
          {usd(u.searchUsd)}
          <div className="text-xs text-muted-foreground">{num(u.searches)} {u.searches === 1 ? "search" : "searches"}</div>
        </>
      ) : none,
  },
  { label: "Interview voice", right: true, cell: (u) => (u.voiceUsd > 0 ? usd(u.voiceUsd) : none) },
  {
    label: "Mailboxes, a month",
    right: true,
    cell: (u) =>
      u.mailboxes > 0 ? (
        <>
          {usd(u.nylasUsdMonth)}
          <div className="text-xs text-muted-foreground">{u.mailboxes} {u.mailboxes === 1 ? "mailbox" : "mailboxes"}</div>
        </>
      ) : none,
  },
];

/** Which accounts cost the most, the costliest first. */
export function CostsPerPerson(props: SpendProps) {
  return (
    <Report {...props}>
      {(data) => (
        <Section title="Who costs us the most" sub={data.accounts > data.byUser.length ? `The costliest ${data.byUser.length} of ${num(data.accounts)} accounts.` : undefined}>
          <DataTable
            rows={data.noAccount.totalUsd > 0 ? [...data.byUser, data.noAccount] : data.byUser}
            keyOf={(u, i) => u.userId || `none-${i}`}
            empty="Nothing spent in this period."
            what="accounts"
            cols={COST_COLS}
          />
        </Section>
      )}
    </Report>
  );
}

/** The prices every estimate above is worked out with. */
export function PricesWePay(props: SpendProps) {
  const p = props.data?.prices;
  if (props.error && !p) return <ErrorBox message={`Couldn't load the prices. ${props.error}`} onRetry={props.reload} />;
  if (!p) return <Loading label="Loading the prices…" />;
  const lines: { what: string; price: string; setting: string }[] = [
    { what: "AI, reading", price: `${usd(p.aiInPerMillion)} per million tokens`, setting: "ai.pricing.*" },
    { what: "AI, writing", price: `${usd(p.aiOutPerMillion)} per million tokens`, setting: "ai.pricing.*" },
    { what: "Reading CVs for search (embeddings)", price: `${usd(p.embeddingPerMillionTokens)} per million tokens`, setting: "SPEND_EMBEDDING_PER_MILLION_TOKENS" },
    { what: "Google search (Serper)", price: `${usd(p.serperPerSearch)} a search`, setting: "SPEND_SERPER_PER_SEARCH" },
    { what: "Web search (Exa)", price: "What Exa reports for each search", setting: "" },
    { what: "Listening in interviews", price: `${usd(p.deepgramSttPerMinute)} a minute`, setting: "SPEND_DEEPGRAM_STT_PER_MINUTE" },
    { what: "The interviewer's voice", price: `${usd(p.deepgramTtsPerThousandChars)} per 1,000 characters`, setting: "SPEND_DEEPGRAM_TTS_PER_THOUSAND_CHARS" },
    { what: "Connected mailbox (Nylas)", price: `${usd(p.nylasPerMailboxMonth)} a month`, setting: "SPEND_NYLAS_PER_MAILBOX" },
  ];
  return (
    <Section title="Prices we pay" sub="Every cost here is an estimate at these prices. The providers' invoices are the real bill.">
      <DataTable
        rows={lines}
        keyOf={(l) => l.what}
        cols={[
          { label: "What", lead: true, cell: (l) => <span className="font-semibold">{l.what}</span> },
          { label: "Price", cell: (l) => l.price },
          { label: "Set by", tech: true, cell: (l) => <code className="break-words text-xs">{l.setting || "—"}</code> },
        ]}
      />
    </Section>
  );
}
