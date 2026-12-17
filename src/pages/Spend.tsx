import { useState } from "react";
import { Link } from "react-router-dom";
import { Section, Stat, Td, Th } from "@/components/admin/primitives";
import { Tabs, useTab } from "@/components/admin/guide";
import { adminApi, type SpendDayLine, type SpendService, type SpendUser, type SpendView } from "@/components/admin/api/adminApi";
import { DAYS_OPTIONS, Empty, ErrorBox, fmtDay, Loading, num, PageTitle, Select, useLoad } from "@/components/admin/kit";

/* SPEND: what the app costs to run - AI tokens, searches, interview voice
   and mailboxes - counted as it runs, at the prices at the foot of the page.
   Estimates: the providers' invoices are the bill. */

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
      return `${num(s.units)} texts · about ${compact(s.inTokens)} tokens`;
    case "seconds":
      return `${(s.units / 60).toLocaleString("en-US", { maximumFractionDigits: 1 })} minutes listened`;
    case "characters":
      return `${num(s.units)} characters spoken`;
    default:
      return `${num(s.calls)} calls · ${compact(s.inTokens)} in, ${compact(s.outTokens)} out tokens`;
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
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Legend">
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
          <div className="relative flex h-36 items-end gap-[2px] border-b border-border" onMouseLeave={() => setHover(null)}>
            {days.map((d, i) => {
              const parts = SERIES.map((s) => ({ ...s, v: d[s.key] })).filter((p) => p.v > 0);
              return (
                <button
                  key={d.day}
                  type="button"
                  className="group flex h-full min-w-0 flex-1 cursor-default flex-col-reverse gap-[2px] rounded-t-[4px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`${fmtDay(d.day)}: ${usd(d.totalUsd)} - AI ${usd(d.aiUsd)}, search ${usd(d.searchUsd)}, voice ${usd(d.voiceUsd)}`}
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                >
                  {parts.map((p, j) => (
                    <span
                      key={p.key}
                      className={`block w-full shrink-0 ${j === parts.length - 1 ? "rounded-t-[4px]" : ""} ${hover != null && hover !== i ? "opacity-60" : ""}`}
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
              className="pointer-events-none absolute top-0 z-10 w-48 rounded-lg border bg-popover p-2.5 text-xs text-popover-foreground shadow-lg"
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
        <div className="mt-2 max-h-72 overflow-auto rounded-md border">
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

// ── by service ─────────────────────────────────────────────────────────

function Services({ services }: { services: SpendService[] }) {
  if (services.length === 0) return <Empty>Nothing used in this period.</Empty>;
  const max = Math.max(...services.map((s) => s.costUsd), 0);
  return (
    <ul className="space-y-3 p-4">
      {services.map((s) => (
        <li key={`${s.service}-${s.unit ?? ""}`} className="space-y-1 text-xs">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-medium">{s.label}</span>
            <span className="tabular-nums font-medium">{usd(s.costUsd)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${max > 0 ? Math.max(1, (s.costUsd / max) * 100) : 0}%` }} />
          </div>
          <div className="text-xs text-muted-foreground">{used(s)}</div>
        </li>
      ))}
    </ul>
  );
}

// ── accounts ───────────────────────────────────────────────────────────

function AccountRow({ u }: { u: SpendUser }) {
  return (
    <tr className="hover:bg-muted/30">
      <Td>
        {u.userId ? (
          <Link to={`/users/${u.userId}`} className="block max-w-[220px] truncate font-medium hover:underline" title={u.email ?? u.userId}>
            {u.email ?? u.username ?? u.userId}
          </Link>
        ) : (
          <span className="font-medium">No account</span>
        )}
        <div className="text-xs text-muted-foreground">
          {u.userId ? (u.email ? u.plan ?? "" : "Account deleted") : "Background work, sign-in pages"}
        </div>
      </Td>
      <Td className="whitespace-nowrap text-right tabular-nums">
        {usd(u.aiUsd)}
        <div className="text-xs text-muted-foreground">{num(u.aiCalls)} calls · {compact(u.inTokens + u.outTokens)} tokens</div>
      </Td>
      <Td className="whitespace-nowrap text-right tabular-nums">
        {u.searches > 0 || u.searchUsd > 0 ? (
          <>
            {usd(u.searchUsd)}
            <div className="text-xs text-muted-foreground">{num(u.searches)} {u.searches === 1 ? "search" : "searches"}</div>
          </>
        ) : <span className="text-muted-foreground">—</span>}
      </Td>
      <Td className="whitespace-nowrap text-right tabular-nums">{u.voiceUsd > 0 ? usd(u.voiceUsd) : <span className="text-muted-foreground">—</span>}</Td>
      <Td className="whitespace-nowrap text-right tabular-nums">
        {u.mailboxes > 0 ? (
          <>
            {usd(u.nylasUsdMonth)}
            <div className="text-xs text-muted-foreground">{u.mailboxes} {u.mailboxes === 1 ? "mailbox" : "mailboxes"}</div>
          </>
        ) : <span className="text-muted-foreground">—</span>}
      </Td>
      <Td className="whitespace-nowrap text-right font-semibold tabular-nums">{usd(u.totalUsd)}</Td>
    </tr>
  );
}

// ── the page ───────────────────────────────────────────────────────────

function Body({ data }: { data: SpendView }) {
  const t = data.totals;
  const ai = t.aiUsd + t.embeddingUsd;
  const p = data.prices;
  const lateStart = data.since != null && data.since > data.from;
  const showNoAccount = data.noAccount.totalUsd > 0;
  const [tab, setTab] = useTab(["overview", "ai", "accounts", "prices"]);

  return (
    <>
      {data.since == null ? (
        <p className="rounded-xl border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          Nothing has been counted yet. Spend is counted from the moment this version runs - every AI call, search and
          interview - and shows here within a minute.
        </p>
      ) : lateStart ? (
        <p className="text-xs text-muted-foreground">Counting started on {fmtDay(data.since)}; days before then show nothing.</p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat tone="brand" label={`Spent, ${data.days} ${data.days === 1 ? "day" : "days"}`} value={usd(t.totalUsd)} sub="AI, search and voice" />
        <Stat label="This month so far" value={usd(data.thisMonthUsd)} sub={`${usd(data.monthEstimateUsd)} with Nylas`} />
        <Stat label="AI" value={usd(ai)} sub={`${compact(t.inTokens + t.outTokens)} tokens`} />
        <Stat label="Search" value={usd(t.searchUsd)} sub={`${num(t.searches)} ${t.searches === 1 ? "search" : "searches"}`} />
        <Stat label="Interview voice" value={usd(t.voiceUsd)} sub="Deepgram" />
        <Stat label="Nylas a month" value={usd(data.nylas.monthUsd)} sub={`${num(data.nylas.mailboxes)} ${data.nylas.mailboxes === 1 ? "mailbox" : "mailboxes"} connected`} />
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Day by day" },
          { id: "ai", label: "What the AI was used for" },
          { id: "accounts", label: "Who spent the most" },
          { id: "prices", label: "Prices used" },
        ]}
      />

      {tab === "overview" && (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Section title="Spend per day">
            <div className="p-4"><DayChart days={data.byDay} /></div>
          </Section>
        </div>
        <Section title="By service">
          <Services services={data.services} />
        </Section>
      </div>
      )}

      {tab === "ai" && (
      <Section title="AI by what it was for">
        {data.aiByPurpose.length === 0 ? (
          <Empty>No AI calls in this period.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr><Th>Model and prompt</Th><Th className="text-right">Calls</Th><Th className="text-right">Tokens in</Th><Th className="text-right">Tokens out</Th><Th className="text-right">Per call</Th><Th className="text-right">Cost</Th></tr>
              </thead>
              <tbody className="divide-y">
                {data.aiByPurpose.map((a) => {
                  const [tier, ...rest] = a.item.split(" | ");
                  const prompt = rest.join(" | ");
                  return (
                    <tr key={a.item} className="hover:bg-muted/30">
                      <Td>
                        <div className="max-w-[420px] truncate" title={a.item}>{prompt || tier}</div>
                        {prompt && <div className="text-xs text-muted-foreground">{tier}</div>}
                      </Td>
                      <Td className="text-right tabular-nums">{num(a.calls)}</Td>
                      <Td className="text-right tabular-nums">{compact(a.inTokens)}</Td>
                      <Td className="text-right tabular-nums">{compact(a.outTokens)}</Td>
                      <Td className="text-right tabular-nums text-muted-foreground">{usd(a.calls ? a.costUsd / a.calls : 0)}</Td>
                      <Td className="text-right font-medium tabular-nums">{usd(a.costUsd)}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      )}

      {tab === "accounts" && (
      <Section title={data.accounts > data.byUser.length ? `Accounts (costliest ${data.byUser.length} of ${num(data.accounts)})` : "Accounts"}>
        {data.byUser.length === 0 && !showNoAccount ? (
          <Empty>No spend in this period.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr><Th>Account</Th><Th className="text-right">AI</Th><Th className="text-right">Search</Th><Th className="text-right">Voice</Th><Th className="text-right">Nylas a month</Th><Th className="text-right">Total</Th></tr>
              </thead>
              <tbody className="divide-y">
                {data.byUser.map((u) => <AccountRow key={u.userId} u={u} />)}
                {showNoAccount && <AccountRow u={data.noAccount} />}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      )}

      {tab === "prices" && (
      <Section title="Prices used">
        <div className="space-y-2 p-4 text-xs text-muted-foreground">
          <p>
            Every figure here is an estimate at these prices, counted as the app runs; the providers' invoices are the bill.
            Exa's cost is the one Exa reports for each search. Nylas is counted per mailbox connected now, a month each.
          </p>
          <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
            <li>AI: {usd(p.aiInPerMillion)} in, {usd(p.aiOutPerMillion)} out per million tokens <code className="tech text-xs">ai.pricing.*</code></li>
            <li>Embeddings: {usd(p.embeddingPerMillionTokens)} per million tokens <code className="tech text-xs">SPEND_EMBEDDING_PER_MILLION_TOKENS</code></li>
            <li>Google search (Serper): {usd(p.serperPerSearch)} a search <code className="tech text-xs">SPEND_SERPER_PER_SEARCH</code></li>
            <li>Interview listening: {usd(p.deepgramSttPerMinute)} a minute <code className="tech text-xs">SPEND_DEEPGRAM_STT_PER_MINUTE</code></li>
            <li>Interviewer voice: {usd(p.deepgramTtsPerThousandChars)} per 1,000 characters <code className="tech text-xs">SPEND_DEEPGRAM_TTS_PER_THOUSAND_CHARS</code></li>
            <li>Nylas: {usd(p.nylasPerMailboxMonth)} a mailbox a month <code className="tech text-xs">SPEND_NYLAS_PER_MAILBOX</code></li>
          </ul>
        </div>
      </Section>
      )}
    </>
  );
}

export function Spend() {
  const [days, setDays] = useState("30");
  const { data, error, loading, reload } = useLoad(() => adminApi.spend(Number(days)), [days]);

  return (
    <div className="space-y-4">
      <PageTitle title="Spend" >
        <Select label="Period" value={days} onChange={setDays} options={DAYS_OPTIONS} />
      </PageTitle>

      {error && <ErrorBox message={`Couldn't load spend. ${error}`} onRetry={reload} />}
      {loading && !data ? <Loading label="Loading spend…" /> : data ? <Body data={data} /> : null}
    </div>
  );
}
