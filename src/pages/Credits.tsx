import { Explain, Tabs, useTab, type TabDef } from "@/components/admin/guide";
import { Fragment, useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Pill, Section, Td, Th } from "@/components/admin/primitives";
import {
  adminCreditsApi,
  fmtCredits,
  isLossRefusal,
  type CreditPack,
  type CreditSettings,
  type CreditsOverview,
  type FeatureRow,
  type Margin,
  type PlanCredits,
} from "@/components/admin/api/adminCreditsApi";
import { PLAN_LABEL } from "@/components/admin/api/adminApi";
import { Btn, Confirm, countryName, Dialog, ErrorBox, fmtDate, inputCls, Loading, PageTitle, useLoad, useToast } from "@/components/admin/kit";

/* CREDITS: the whole price list in one place.

   Settings      credits on or off, Free's monthly credits, the profile bonus,
                 mailbox warning and grace days, the "running low" line, how
                 many tokens of AI work make a credit, and what a top-up
                 credit costs in India
   Prices        each feature's credits (India's own if set), its cost to us,
                 and the margin at the cheapest credit we sell. AI work is
                 billed by tokens: its number is only the balance needed to
                 start one
   Plans         monthly credits and included mailboxes per plan
   Packs         top-ups: add, change, take off sale, delete. Their price is
                 credits x the top-up rate, plus GST, paid as a one-time
                 Razorpay order, so no Razorpay plan or price id is needed

   Plans and top-ups are sold in India only for now; other countries see
   "coming soon" and can still use the free trial.

   Every change applies within seconds, with no deploy. A change that would
   sell anything below cost is refused by the server; this page shows what
   would lose money and asks before saving it anyway. */

/** Plans and top-ups are sold in India only for now. */
const COUNTRIES = ["IN"] as const;

const pct = (n: number) => `${Math.round(n * 100)}%`;
const usd = (n: number) => `$${n < 0.1 ? n.toFixed(4) : n.toFixed(2)}`;

/** Runs a save; on a loss refusal asks, then sends it again with allowLoss. */
function useGuardedSave(onSaved: (o: CreditsOverview) => void) {
  const [ask, setAsk] = useState<{ message: string; retry: () => Promise<CreditsOverview> } | null>(null);
  const toast = useToast();
  const run = async (save: (allowLoss: boolean) => Promise<CreditsOverview>, done: string) => {
    try {
      onSaved(await save(false));
      toast.show(done);
    } catch (e) {
      if (isLossRefusal(e)) {
        setAsk({ message: (e as Error).message, retry: () => save(true) });
        return;
      }
      throw e;
    }
  };
  const node = (
    <>
      {toast.node}
      {ask && (
        <Confirm
          title="This sells at a loss"
          danger
          body={
            <>
              <p>{ask.message.replace(" Send allowLoss to save it anyway.", "")}</p>
              <p className="mt-2">Save it anyway? Every sale of it loses money until it changes back.</p>
            </>
          }
          confirmLabel="Save at a loss"
          onConfirm={async () => {
            onSaved(await ask.retry());
            toast.show("Saved, at a loss.");
          }}
          onClose={() => setAsk(null)}
        />
      )}
    </>
  );
  return { run, node };
}

export function Credits() {
  const { data, error, loading, reload, setData } = useLoad(() => adminCreditsApi.overview(), []);
  const guarded = useGuardedSave((o) => setData(o));

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <PageTitle title="Credits">
        <Btn onClick={reload} busy={loading}>Refresh</Btn>
      </PageTitle>

      <CreditTabs
        o={data}
        profit={
          <>
            <Profit o={data} />
            <div className="tech block">
              <AiBilling o={data} />
            </div>
          </>
        }
        prices={<Prices o={data} run={guarded.run} />}
        plans={<Plans o={data} run={guarded.run} />}
        packs={<Packs o={data} run={guarded.run} onChanged={setData} />}
        settings={<Settings s={data.settings} onSaved={() => reload()} />}
      />
      {guarded.node}
    </div>
  );
}

/** One part of the page at a time: the profit check first, because it says whether anything loses money. */
function CreditTabs({
  o,
  profit,
  prices,
  plans,
  packs,
  settings,
}: {
  o: CreditsOverview;
  profit: React.ReactNode;
  prices: React.ReactNode;
  plans: React.ReactNode;
  packs: React.ReactNode;
  settings: React.ReactNode;
}) {
  const losses = o.economics.losses.length;
  const tabs: TabDef[] = [
    { id: "profit", label: "Profit check", badge: losses ? `${losses} at a loss` : undefined, alert: losses > 0 },
    { id: "prices", label: "What features cost" },
    { id: "plans", label: "Credits in each plan" },
    { id: "packs", label: "Top-up packs" },
    { id: "settings", label: "Settings" },
  ];
  const [tab, setTab] = useTab(tabs.map((t) => t.id));
  return (
    <div className="space-y-4">
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      <div role="tabpanel" aria-labelledby={`tab-${tab}`} className="space-y-5">
        {tab === "profit" ? profit : tab === "prices" ? prices : tab === "plans" ? plans : tab === "packs" ? packs : settings}
      </div>
    </div>
  );
}

// ── the profit check ─────────────────────────────────────────────────────

function Profit({ o }: { o: CreditsOverview }) {
  const { floors, losses, margins } = o.economics;
  const warn = margins.filter((m) => m.warn && !m.loss);
  return (
    <Section
      title="Profit check"
      action={losses.length ? <Pill tone="bad">{losses.length} at a loss</Pill> : <Pill tone="ok">Everything makes money</Pill>}
    >
      <div className="space-y-3 p-4 text-sm">
        <div className="grid gap-3 sm:grid-cols-3">
          {floors.map((f) => (
            <div key={f.country} className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Least we earn per credit in {countryName(f.country)}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{usd(f.usdPerCredit)}</p>
              <p className="text-xs text-muted-foreground">from {f.cheapestFrom}, after card fees</p>
            </div>
          ))}
        </div>
        {losses.length > 0 && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-red-700 dark:text-red-300">
            <p className="flex items-center gap-1.5 font-medium">
              <AlertTriangle className="h-4 w-4" /> Sold below cost
            </p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
              {losses.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        )}
        {warn.length > 0 && (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            Only a little profit on: {warn.map((m) => `${featureLabel(o, m.feature)} (${pct(m.margin)})`).join(", ")}.
          </p>
        )}
        <Explain>
          <p>
            A credit is worth the least when bought in the cheapest plan or pack per credit in a country. Every price is
            checked against that, so a feature makes money however its credits were bought.
          </p>
        </Explain>
      </div>
    </Section>
  );
}

// ── how AI work and top-ups are priced ───────────────────────────────────

function AiBilling({ o }: { o: CreditsOverview }) {
  const ai = o.ai;
  const top = o.topUps;
  if (!ai && !top) return null;
  return (
    <Section title="How AI work and top-ups are priced">
      <div className="grid gap-3 p-4 text-sm sm:grid-cols-2">
        {ai && (
          <div className="rounded-lg border p-3" data-ai-billing>
            <p className="text-xs text-muted-foreground">One credit of AI work</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{ai.tokensPerCredit.toLocaleString()} tokens</p>
            <p className="text-xs text-muted-foreground">
              Output tokens count {ai.outputTokenWeight}x. At worst a credit costs us {usd(ai.worstCostPerCreditUsd)}.
            </p>
            <p className="mt-2 text-xs text-muted-foreground">{ai.about}</p>
          </div>
        )}
        {top && (
          <div className="rounded-lg border p-3" data-top-up-rate>
            <p className="text-xs text-muted-foreground">One top-up credit in India</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">₹{(top.paisePerCredit / 100).toFixed(2)}</p>
            <p className="text-xs text-muted-foreground">Before GST: {top.gstPercent}% is added at checkout.</p>
            <p className="mt-2 text-xs text-muted-foreground">{top.about}</p>
          </div>
        )}
      </div>
    </Section>
  );
}

// ── settings ─────────────────────────────────────────────────────────────

const SETTING_FIELDS: { key: keyof CreditSettings; label: string; help: string }[] = [
  { key: "freeMonthlyCredits", label: "Free credits a month", help: "Every account on Free, each 30 days." },
  { key: "profileBonusCredits", label: "Profile bonus", help: "Once, for finishing the profile. 0 turns it off." },
  { key: "profileBonusDays", label: "Bonus lasts (days)", help: "Then what's left of it expires." },
  { key: "mailboxWarnDays", label: "Mailbox warning (days)", help: "How long before a paid mailbox renews we warn there aren't enough credits." },
  { key: "mailboxGraceDays", label: "Mailbox grace (days)", help: "After the renewal date, before it's paused and deleted at Nylas." },
  { key: "lowBalanceCredits", label: "Running low at", help: "Credits left when we email (a tenth of the plan's at most)." },
];

/** AI billing and the top-up rate: each with the limits the server checks. */
const RATE_FIELDS: {
  key: "tokensPerCredit" | "outputTokenWeight" | "topUpPaisePerCredit";
  label: string;
  help: string;
  min: number;
  max: number;
  step: number;
  /** Shown and typed in rupees, stored in paise. */
  rupees?: boolean;
}[] = [
  {
    key: "tokensPerCredit",
    label: "Tokens per credit",
    help: "Weighted tokens of AI work that make one credit (1,000 to 1,000,000). Fewer tokens: AI work uses more credits.",
    min: 1000,
    max: 1_000_000,
    step: 500,
  },
  {
    key: "outputTokenWeight",
    label: "Output token weight",
    help: "How many input tokens one output token counts as (1 to 20). Cerebras charges about twice as much for output.",
    min: 1,
    max: 20,
    step: 0.1,
  },
  {
    key: "topUpPaisePerCredit",
    label: "Top-up price per credit (₹, before GST)",
    help: "What a top-up credit costs in India before GST (₹0.10 to ₹1,000). 18% GST is added at checkout. Every pack's price follows it.",
    min: 0.1,
    max: 1000,
    step: 0.05,
    rupees: true,
  },
];

function Settings({ s, onSaved }: { s: CreditSettings; onSaved: (s: CreditSettings) => void }) {
  const [form, setForm] = useState<CreditSettings>(s);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const [loss, setLoss] = useState<string | null>(null);
  const toast = useToast();
  const dirty = JSON.stringify(form) !== JSON.stringify(s);

  const save = async (allowLoss = false) => {
    setBusy(true);
    setErr(null);
    try {
      const saved = await adminCreditsApi.saveSettings({ ...form, allowLoss });
      setForm(saved);
      onSaved(saved);
      toast.show(allowLoss ? "Settings saved, at a loss." : "Settings saved.");
    } catch (e) {
      if (!allowLoss && isLossRefusal(e)) setLoss((e as Error).message);
      else setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title="Settings"
      action={
        <span className="text-xs text-muted-foreground">
          {s.updatedAt ? `Changed ${fmtDate(s.updatedAt)}${s.updatedBy ? ` by ${s.updatedBy}` : ""}` : "Defaults"}
        </span>
      }
    >
      <div className="space-y-4 p-4">
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(e) => (e.target.checked ? setForm({ ...form, enabled: true }) : setConfirmOff(true))}
          />
          <span>
            <b>Credits are {form.enabled ? "on" : "off"}.</b>{" "}
            <span className="text-muted-foreground">Off: plans go back to their daily and monthly limits.</span>
          </span>
        </label>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SETTING_FIELDS.map((f) => (
            <label key={f.key} className="space-y-1 text-sm">
              <span className="font-medium">{f.label}</span>
              <input
                className={inputCls}
                type="number"
                min={0}
                value={Number(form[f.key] ?? 0)}
                onChange={(e) => setForm({ ...form, [f.key]: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
              />
              <span className="block text-xs text-muted-foreground">{f.help}</span>
            </label>
          ))}
        </div>
        <details className="group border-t pt-4" data-advanced-rates>
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium [&::-webkit-details-marker]:hidden">
            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
            Advanced: AI billing and top-up price
          </summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {RATE_FIELDS.map((f) => {
            const raw = Number(form[f.key] ?? 0);
            const shown = f.rupees ? raw / 100 : raw;
            return (
              <label key={f.key} className="space-y-1 text-sm">
                <span className="font-medium">{f.label}</span>
                <input
                  className={inputCls}
                  type="number"
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  value={shown}
                  data-setting={f.key}
                  onChange={(e) => {
                    const n = Number(e.target.value) || 0;
                    const stored =
                      f.key === "outputTokenWeight" ? Math.round(n * 100) / 100 : f.rupees ? Math.round(n * 100) : Math.round(n);
                    setForm({ ...form, [f.key]: stored });
                  }}
                />
                <span className="block text-xs text-muted-foreground">{f.help}</span>
              </label>
            );
          })}
        </div>
        </details>
        {err && <ErrorBox message={err} />}
        <div className="flex gap-2">
          <Btn tone="primary" onClick={() => save()} busy={busy} disabled={!dirty}>
            Save settings
          </Btn>
          {dirty && <Btn onClick={() => setForm(s)}>Undo</Btn>}
        </div>
      </div>
      {confirmOff && (
        <Confirm
          title="Turn credits off?"
          danger
          body="Every account goes back to its plan's daily and monthly limits as soon as you save. Balances are kept and come back when credits are on again."
          confirmLabel="Turn off (then save)"
          onConfirm={async () => setForm({ ...form, enabled: false })}
          onClose={() => setConfirmOff(false)}
        />
      )}
      {loss && (
        <Confirm
          title="This sells at a loss"
          danger
          body={
            <>
              <p>{loss.replace(" Send allowLoss to save it anyway.", "")}</p>
              <p className="mt-2">Save it anyway? Every sale of it loses money until it changes back.</p>
            </>
          }
          confirmLabel="Save at a loss"
          onConfirm={async () => save(true)}
          onClose={() => setLoss(null)}
        />
      )}
      {toast.node}
    </Section>
  );
}

// ── prices ───────────────────────────────────────────────────────────────

type Run = (save: (allowLoss: boolean) => Promise<CreditsOverview>, done: string) => Promise<void>;

/** A feature's name from its code, for lines that only carry the code. */
function featureLabel(o: CreditsOverview, code: string) {
  return o.features.find((f) => f.feature === code)?.label || code;
}

function worstMargin(margins: Margin[], feature: string): Margin | null {
  const mine = margins.filter((m) => m.feature === feature);
  if (!mine.length) return null;
  return mine.reduce((a, b) => (b.margin < a.margin ? b : a));
}

function Prices({ o, run }: { o: CreditsOverview; run: Run }) {
  const [editing, setEditing] = useState<FeatureRow | null>(null);
  const groups = useMemo(() => {
    const m = new Map<string, FeatureRow[]>();
    o.features.forEach((f) => m.set(f.group, [...(m.get(f.group) ?? []), f]));
    return [...m.entries()];
  }, [o.features]);

  return (
    <Section title="What each thing costs in credits">
      <div className="px-4 pt-3">
        <Explain title="How to read this list">
          <p>Users never see this list. “Costs us” is our cost for one use; “Profit” is what's left from the cheapest credit we sell.</p>
          <p>
            Work marked “Charged by AI use” is charged for the AI it really uses, at the rate in Settings. Its number here
            is only the balance a user needs before it starts.
          </p>
        </Explain>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <Th>Feature</Th>
              <Th className="text-right">Credits</Th>
              <Th className="text-right">Costs us</Th>
              <Th className="text-right">Profit</Th>
              <Th> </Th>
            </tr>
          </thead>
          <tbody>
            {groups.map(([group, rows]) => (
              <Fragment key={group}>
                <tr className="bg-muted/40">
                  <Td colSpan={5} className="text-xs font-semibold text-muted-foreground">
                    {group}
                  </Td>
                </tr>
                {rows.map((f) => {
                  const w = worstMargin(o.economics.margins, f.feature);
                  return (
                    <tr key={f.feature} className="border-b last:border-0">
                      <Td title={f.about}>
                        <div className="font-medium">{f.label}</div>
                        <div className="text-xs text-muted-foreground">{f.unit}</div>
                      </Td>
                      <Td className="text-right tabular-nums">
                        {fmtCredits(f.credits)}
                        {f.billing === "TOKENS" && (
                          <div className="text-xs text-muted-foreground" data-billed-by-tokens>
                            Charged by AI use
                          </div>
                        )}
                        {Object.entries(f.countries).map(([c, v]) => (
                          <div key={c} className="text-xs text-muted-foreground">{countryName(c)}: {fmtCredits(v)}</div>
                        ))}
                        {f.changed && <div className="text-xs text-muted-foreground">was {fmtCredits(f.defaultCredits)}</div>}
                      </Td>
                      <Td className="text-right tabular-nums">{usd(f.costUsd)}</Td>
                      <Td className="text-right">
                        {w ? (
                          <Pill tone={w.loss ? "bad" : w.warn ? "warn" : "ok"}>
                            {w.loss ? `Loses ${pct(-w.margin)}` : w.warn ? `Small: ${pct(w.margin)}` : pct(w.margin)}
                          </Pill>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </Td>
                      <Td className="text-right">
                        <Btn onClick={() => setEditing(f)}>Change</Btn>
                      </Td>
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {editing && <PriceDialog f={editing} run={run} onClose={() => setEditing(null)} />}
    </Section>
  );
}

function PriceDialog({ f, run, onClose }: { f: FeatureRow; run: Run; onClose: () => void }) {
  const [credits, setCredits] = useState(String(f.credits));
  const [countries, setCountries] = useState<Record<string, string>>(
    Object.fromEntries(COUNTRIES.map((c) => [c, f.countries[c] != null ? String(f.countries[c]) : ""])),
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    const n = Number(credits);
    if (!(n >= 0)) return setErr("Enter the credits, 0 or more.");
    const c: Record<string, number> = {};
    for (const [k, v] of Object.entries(countries)) {
      if (v.trim() === "") continue;
      const x = Number(v);
      if (!(x >= 0)) return setErr(`${k}: enter a number, or leave it blank.`);
      c[k] = x;
    }
    setBusy(true);
    setErr(null);
    try {
      await run((allowLoss) => adminCreditsApi.setPrice(f.feature, { credits: n, countries: c, allowLoss }), `${f.label}: saved.`);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title={`${f.label}: credits ${f.unit}`} onClose={onClose}>
      <div className="space-y-3 text-sm">
        {f.billing === "TOKENS" && (
          <p className="rounded-md border bg-muted/40 p-2 text-xs">
            This is AI work billed by the tokens it uses. The number below is only the balance a user needs to start
            one; what it really costs follows "Tokens per credit" in Settings.
          </p>
        )}
        <label className="block space-y-1">
          <span className="font-medium">{f.billing === "TOKENS" ? "Credits needed to start" : "Credits, everywhere"}</span>
          <input className={inputCls} type="number" min={0} step={0.01} value={credits} onChange={(e) => setCredits(e.target.value)} />
        </label>
        <p className="text-xs text-muted-foreground">India's own price replaces it there. Blank: the price above.</p>
        <div className="grid grid-cols-3 gap-2">
          {COUNTRIES.map((c) => (
            <label key={c} className="space-y-1">
              <span className="text-xs font-medium">{c}</span>
              <input
                className={inputCls}
                type="number"
                min={0}
                step={0.01}
                value={countries[c]}
                onChange={(e) => setCountries({ ...countries, [c]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Costs us about {usd(f.costUsd)} {f.unit}. Default: {fmtCredits(f.defaultCredits)} credits.</p>
        {err && <ErrorBox message={err} />}
        <div className="flex flex-wrap justify-between gap-2">
          {f.changed ? (
            <Btn
              onClick={async () => {
                setBusy(true);
                try {
                  await run(() => adminCreditsApi.resetPrice(f.feature), `${f.label}: back to the default.`);
                  onClose();
                } catch (e) {
                  setErr((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
              disabled={busy}
            >
              <RotateCcw className="h-3.5 w-3.5" /> Back to default
            </Btn>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
            <Btn tone="primary" onClick={save} busy={busy}>Save</Btn>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

// ── plans ────────────────────────────────────────────────────────────────

function Plans({ o, run }: { o: CreditsOverview; run: Run }) {
  const [editing, setEditing] = useState<PlanCredits | null>(null);
  return (
    <Section title="What each plan gives" action={<span className="text-xs text-muted-foreground">every 30 days, when the plan is paid</span>}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <Th>Plan</Th>
              <Th className="text-right">Credits a month</Th>
              <Th className="text-right">Mailboxes included</Th>
              <Th> </Th>
            </tr>
          </thead>
          <tbody>
            {o.plans.map((p) => (
              <tr key={p.planKey} className="border-b last:border-0">
                <Td>
                  {PLAN_LABEL[p.planKey as keyof typeof PLAN_LABEL] ?? p.planKey}
                  {p.setByAdmin && <span className="ml-2"><Pill tone="info">changed</Pill></span>}
                </Td>
                <Td className="text-right tabular-nums">{fmtCredits(p.monthlyCredits)}</Td>
                <Td className="text-right tabular-nums">{p.includedMailboxes}</Td>
                <Td className="text-right">
                  <Btn onClick={() => setEditing(p)}>Change</Btn>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && <PlanDialog p={editing} run={run} onClose={() => setEditing(null)} />}
    </Section>
  );
}

function PlanDialog({ p, run, onClose }: { p: PlanCredits; run: Run; onClose: () => void }) {
  const [monthly, setMonthly] = useState(String(p.monthlyCredits));
  const [mailboxes, setMailboxes] = useState(String(p.includedMailboxes));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    const m = Math.floor(Number(monthly));
    const b = Math.floor(Number(mailboxes));
    if (!(m >= 0) || !(b >= 0)) return setErr("Whole numbers, 0 or more.");
    setBusy(true);
    setErr(null);
    try {
      await run(
        (allowLoss) => adminCreditsApi.setPlan(p.planKey, { monthlyCredits: m, includedMailboxes: b, allowLoss }),
        "Plan saved. It applies from each account's next month.",
      );
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog title={`${PLAN_LABEL[p.planKey as keyof typeof PLAN_LABEL] ?? p.planKey}: credits`} onClose={onClose}>
      <div className="space-y-3 text-sm">
        <label className="block space-y-1">
          <span className="font-medium">Credits every 30 days</span>
          <input className={inputCls} type="number" min={0} value={monthly} onChange={(e) => setMonthly(e.target.value)} />
        </label>
        <label className="block space-y-1">
          <span className="font-medium">Mailboxes included (no monthly charge)</span>
          <input className={inputCls} type="number" min={0} value={mailboxes} onChange={(e) => setMailboxes(e.target.value)} />
        </label>
        <p className="text-xs text-muted-foreground">
          More credits for the same price makes each credit cheaper: the profit check runs before saving.
        </p>
        {err && <ErrorBox message={err} />}
        <div className="flex justify-end gap-2">
          <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
          <Btn tone="primary" onClick={save} busy={busy}>Save</Btn>
        </div>
      </div>
    </Dialog>
  );
}

// ── packs ────────────────────────────────────────────────────────────────

const NEW_PACK: CreditPack = {
  code: "",
  name: "",
  description: "",
  credits: 200,
  validityDays: 90,
  active: false,
  sortOrder: 99,
};

function Packs({ o, run, onChanged }: { o: CreditsOverview; run: Run; onChanged: (o: CreditsOverview) => void }) {
  const [editing, setEditing] = useState<{ pack: CreditPack; isNew: boolean } | null>(null);
  const [deleting, setDeleting] = useState<CreditPack | null>(null);
  return (
    <Section
      title="Top-up packs"
      action={
        <Btn onClick={() => setEditing({ pack: NEW_PACK, isNew: true })}>
          <Plus className="h-3.5 w-3.5" /> Add a pack
        </Btn>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <Th>Pack</Th>
              <Th className="text-right">Credits</Th>
              <Th className="text-right">Lasts</Th>
              <Th>Price in India</Th>
              <Th>On sale</Th>
              <Th> </Th>
            </tr>
          </thead>
          <tbody>
            {o.packs.map((p) => (
              <tr key={p.code} className="border-b last:border-0">
                <Td>
                  <div className="font-medium">{p.name}</div>
                  <div className="tech text-xs text-muted-foreground">{p.code}</div>
                </Td>
                <Td className="text-right tabular-nums">{fmtCredits(p.credits)}</Td>
                <Td className="text-right tabular-nums">{p.validityDays} days</Td>
                <Td className="text-xs" data-pack-price>
                  {p.india ? (
                    <>
                      <div className="font-medium">{p.india.shown}</div>
                      {p.india.taxNote && <div className="text-muted-foreground">{p.india.taxNote}</div>}
                    </>
                  ) : (
                    "—"
                  )}
                </Td>
                <Td>{p.active ? <Pill tone="ok">On sale</Pill> : <Pill>Off sale</Pill>}</Td>
                <Td className="whitespace-nowrap text-right">
                  <Btn onClick={() => setEditing({ pack: p, isNew: false })}>Change</Btn>{" "}
                  <Btn tone="danger" onClick={() => setDeleting(p)} aria-label={`Delete ${p.name}`}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Btn>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="px-4 pb-3">
        <Explain title="How top-up prices work">
          <p>A pack's price is its credits times the top-up price in Settings, plus 18% GST at checkout. Sold in India only.</p>
          <p>It's a one-time Razorpay payment, so a pack needs no Razorpay plan.</p>
          <p>Taking a pack off sale or deleting it keeps the credits people already bought.</p>
        </Explain>
      </div>
      {editing && (
        <PackDialog
          start={editing.pack}
          isNew={editing.isNew}
          run={run}
          topUpPaise={o.topUps?.paisePerCredit ?? o.settings.topUpPaisePerCredit}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <Confirm
          title={`Delete ${deleting.name}?`}
          danger
          body="It stops being sold. Credits already bought from it stay until they expire, and its refunds still work."
          confirmLabel="Delete"
          onConfirm={async () => onChanged(await adminCreditsApi.deletePack(deleting.code))}
          onClose={() => setDeleting(null)}
        />
      )}
    </Section>
  );
}

/** "200 credits sell for ₹400.00 + GST (₹472.00 at checkout)." from the top-up rate. */
function packPriceLine(credits: number, paisePerCredit: number | undefined): string {
  if (!paisePerCredit || !(credits > 0)) return "";
  const rupees = (credits * paisePerCredit) / 100;
  const fmt = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${fmtCredits(credits)} credits sell for ₹${fmt(rupees)} + GST (₹${fmt(Math.round(rupees * 118) / 100)} at checkout).`;
}

function PackDialog({
  start,
  isNew,
  run,
  onClose,
  topUpPaise,
}: {
  start: CreditPack;
  isNew: boolean;
  run: Run;
  onClose: () => void;
  topUpPaise?: number;
}) {
  const [p, setP] = useState<CreditPack>(start);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    const code = p.code.trim().toUpperCase();
    if (!/^[A-Z0-9_]{2,20}$/.test(code)) return setErr("Code: 2 to 20 capital letters, numbers or _.");
    if (!p.name.trim()) return setErr("Give it a name.");
    if (!(p.credits > 0)) return setErr("Credits must be more than 0.");
    if (!(p.validityDays > 0)) return setErr("It has to last at least a day.");
    setBusy(true);
    setErr(null);
    try {
      await run(
        (allowLoss) =>
          adminCreditsApi.savePack(code, {
            name: p.name.trim(),
            description: p.description?.trim() || null,
            credits: p.credits,
            validityDays: p.validityDays,
            active: p.active,
            sortOrder: p.sortOrder,
            allowLoss,
          }),
        `${p.name}: saved.`,
      );
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title={isNew ? "Add a top-up pack" : `Change ${start.name}`} onClose={onClose} wide>
      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <label className="space-y-1">
          <span className="font-medium">Code</span>
          <input className={inputCls} value={p.code} disabled={!isNew} onChange={(e) => setP({ ...p, code: e.target.value })} placeholder="MINI" />
        </label>
        <label className="space-y-1">
          <span className="font-medium">Name</span>
          <input className={inputCls} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} placeholder="Mini" />
        </label>
        <label className="space-y-1 sm:col-span-2">
          <span className="font-medium">Description</span>
          <input className={inputCls} value={p.description ?? ""} onChange={(e) => setP({ ...p, description: e.target.value })} />
        </label>
        <label className="space-y-1">
          <span className="font-medium">Credits</span>
          <input className={inputCls} type="number" min={1} value={p.credits} onChange={(e) => setP({ ...p, credits: Math.floor(Number(e.target.value) || 0) })} />
        </label>
        <label className="space-y-1">
          <span className="font-medium">Lasts (days)</span>
          <input className={inputCls} type="number" min={1} value={p.validityDays} onChange={(e) => setP({ ...p, validityDays: Math.floor(Number(e.target.value) || 0) })} />
        </label>
        <div className="space-y-1 sm:col-span-2" data-pack-price-note>
          <span className="font-medium">Price in India</span>
          <p className="text-xs text-muted-foreground">
            {packPriceLine(p.credits, topUpPaise)} Set by the top-up rate in Settings, so there is nothing to type here
            and no Razorpay price id to add.
          </p>
        </div>
        <label className="space-y-1">
          <span className="font-medium">Order on the page</span>
          <input className={inputCls} type="number" value={p.sortOrder} onChange={(e) => setP({ ...p, sortOrder: Math.floor(Number(e.target.value) || 0) })} />
        </label>
        <label className="flex items-center gap-2 sm:col-span-2">
          <input type="checkbox" checked={p.active} onChange={(e) => setP({ ...p, active: e.target.checked })} />
          <span>On sale</span>
        </label>
      </div>
      {err && <div className="mt-3"><ErrorBox message={err} /></div>}
      <div className="mt-4 flex justify-end gap-2">
        <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
        <Btn tone="primary" onClick={save} busy={busy}>Save</Btn>
      </div>
    </Dialog>
  );
}
