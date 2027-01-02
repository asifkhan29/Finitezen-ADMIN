import { Explain } from "@/components/admin/guide";
import { useMemo, useState } from "react";
import { CircleCheck, Plus, RotateCcw, Trash2, TriangleAlert } from "lucide-react";
import { Pill, Section } from "@/components/admin/primitives";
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
import { Btn, Confirm, countryName, DataTable, Dialog, ErrorBox, fmtDate, inputCls, Loading, useLoad, useToast } from "@/components/admin/kit";
import { Switch } from "@/components/ui/switch";
import { Page } from "@/components/admin/page";
import { PAGES } from "@/components/admin/pages";
import { Choices } from "@/components/admin/strip";
import { Referrals } from "./Referrals";

/* CREDITS: the whole price list in one place, one part at a time. The profit
   check comes first, because it says whether anything loses money.

   Settings      credits on or off, Free's monthly credits, the profile bonus,
                 the "running low" line, how many tokens of AI work make a credit, and what a top-up
                 credit costs in India
   Prices        each feature's credits (India's own if set), its cost to us,
                 and the margin at the cheapest credit we sell. AI work is
                 billed by tokens: its number is only the balance needed to
                 start one
   Plans         monthly credits and included mailboxes per plan
   Packs         top-ups: add, change, take off sale, delete. Their price is
                 credits x the top-up rate, paid as a one-time
                 Razorpay order, so no Razorpay plan or price id is needed
   Refer and earn   credits for inviting friends, and accounts held back
                 (Referrals.tsx)

   This page prices India, in rupees. Accounts that hire in the US or Saudi
   Arabia have their own prices, in dollars and riyals (the Plans page, and
   PlanPricing on the server for the top-ups).

   Every change applies within seconds, with no deploy. A change that would
   sell anything below cost is refused by the server; this page shows what
   would lose money and asks before saving it anyway. */

/** The country these rupee prices are for. */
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
  const losses = data?.economics.losses.length ?? 0;
  const part = (show: (o: CreditsOverview) => React.ReactNode) =>
    data ? (
      <>
        {error && <ErrorBox message={error} onRetry={reload} />}
        {show(data)}
      </>
    ) : error ? (
      <ErrorBox message={error} onRetry={reload} />
    ) : (
      loading && <Loading label="Loading credits…" />
    );

  return (
    <>
      <Page
        page={PAGES.credits}
        marks={{ profit: losses ? { n: `${losses} at a loss`, alert: true } : undefined }}
        show={{
          profit: part((o) => <Profit o={o} />),
          prices: part((o) => <Prices o={o} run={guarded.run} />),
          plans: part((o) => <Plans o={o} run={guarded.run} />),
          packs: part((o) => <Packs o={o} run={guarded.run} onChanged={setData} />),
          invites: <Referrals />,
          settings: part((o) => <Settings s={o.settings} onSaved={() => reload()} />),
        }}
      />
      {guarded.node}
    </>
  );
}

// ── the profit check ─────────────────────────────────────────────────────

function Profit({ o }: { o: CreditsOverview }) {
  const { floors, losses, margins } = o.economics;
  const warn = margins.filter((m) => m.warn && !m.loss);
  return (
    <>
      {losses.length > 0 ? (
        <section className="px-note px-note--bad p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <TriangleAlert className="h-5 w-5" aria-hidden /> Sold for less than it costs us
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {losses.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </section>
      ) : (
        <section className="px-card flex items-center gap-4 p-4 sm:p-5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            <CircleCheck className="h-6 w-6" aria-hidden />
          </span>
          <div>
            <h2 className="text-lg font-semibold">Everything makes money</h2>
            <p className="text-sm text-muted-foreground">Nothing is sold for less than it costs us.</p>
          </div>
        </section>
      )}

      {warn.length > 0 && (
        <p className="px-note px-4 py-3 text-sm">
          Only a little profit on {warn.map((m) => `${featureLabel(o, m.feature)} (${pct(m.margin)})`).join(", ")}.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {floors.map((f) => (
          <div key={f.country} className="px-card p-4 sm:p-5">
            <p className="text-sm text-muted-foreground">Least we earn per credit in {countryName(f.country)}</p>
            <p className="mt-1 text-2xl font-semibold tracking-[-0.03em]">{usd(f.usdPerCredit)}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">from {f.cheapestFrom}, after card fees</p>
          </div>
        ))}
      </div>
      <div className="tech">
        <AiBilling o={o} />
      </div>
      <Explain>
        <p>
          A credit is worth the least when bought in the cheapest plan or pack per credit in a country. Every price is
          checked against that, so a feature makes money however its credits were bought.
        </p>
      </Explain>
    </>
  );
}

// ── how AI work and top-ups are priced (with Technical details on) ───────

function AiBilling({ o }: { o: CreditsOverview }) {
  const ai = o.ai;
  const top = o.topUps;
  if (!ai && !top) return null;
  return (
    <div className="grid gap-4 text-sm sm:grid-cols-2">
      {ai && (
        <div className="px-card p-4 sm:p-5" data-ai-billing>
          <p className="text-sm text-muted-foreground">One credit of AI work</p>
          <p className="mt-1 text-2xl font-semibold tracking-[-0.03em]">{ai.tokensPerCredit.toLocaleString()} tokens</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Output tokens count {ai.outputTokenWeight}x. At worst a credit costs us {usd(ai.worstCostPerCreditUsd)}.
          </p>
          <p className="mt-2 text-xs text-muted-foreground">{ai.about}</p>
        </div>
      )}
      {top && (
        <div className="px-card p-4 sm:p-5" data-top-up-rate>
          <p className="text-sm text-muted-foreground">One top-up credit in India</p>
          <p className="mt-1 text-2xl font-semibold tracking-[-0.03em]">₹{(top.paisePerCredit / 100).toFixed(2)}</p>
          <p className="mt-2 text-xs text-muted-foreground">{top.about}</p>
        </div>
      )}
    </div>
  );
}

// ── settings ─────────────────────────────────────────────────────────────

const SETTING_FIELDS: { key: keyof CreditSettings; group: "free" | "low"; label: string; help: string }[] = [
  { key: "freeMonthlyCredits", group: "free", label: "Free credits a month", help: "Every account on Free, each 30 days." },
  { key: "profileBonusCredits", group: "free", label: "Profile bonus", help: "Once, for finishing the profile. 0 turns it off." },
  { key: "profileBonusDays", group: "free", label: "Bonus lasts (days)", help: "Then what's left of it expires." },
  { key: "lowBalanceCredits", group: "low", label: "Running low at", help: "Credits left when we email (a tenth of the plan's at most)." },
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
    label: "Top-up price per credit (₹)",
    help: "What a top-up credit costs in India (₹0.10 to ₹1,000). No tax is added. Every pack's price follows it.",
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
  const [see, setSee] = useState("free");
  const toast = useToast();
  const dirty = JSON.stringify(form) !== JSON.stringify(s);
  const changedIn = (keys: string[]) => keys.some((k) => form[k as keyof CreditSettings] !== s[k as keyof CreditSettings]);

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
    <>
      <div className="px-card flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
        <div className="min-w-0 flex-1 basis-60">
          <label htmlFor="credits-on" className="text-base font-semibold">Credits are {form.enabled ? "on" : "off"}</label>
          <p className="text-sm text-muted-foreground">
            {form.enabled ? "Turned off, plans go back to their daily and monthly limits." : "Plans use their daily and monthly limits."}
            {form.enabled !== s.enabled && <b className="font-semibold text-foreground"> Not saved yet.</b>}
          </p>
        </div>
        <Switch id="credits-on" checked={form.enabled} onCheckedChange={(on) => (on ? setForm({ ...form, enabled: true }) : setConfirmOff(true))} />
      </div>

      <Choices
        label="Set"
        value={see}
        onChange={setSee}
        options={[
          { value: "free", label: "Free accounts", dirty: changedIn(SETTING_FIELDS.filter((f) => f.group === "free").map((f) => f.key)) },
          { value: "low", label: "Warnings", dirty: changedIn(SETTING_FIELDS.filter((f) => f.group === "low").map((f) => f.key)) },
          { value: "rates", label: "AI and top-up price", dirty: changedIn(RATE_FIELDS.map((f) => f.key)) },
        ]}
      />

      <Section
        title={see === "free" ? "What Free accounts get" : see === "low" ? "When people are warned" : "What AI work and top-ups cost"}
        sub={s.updatedAt ? `Last changed ${fmtDate(s.updatedAt)}${s.updatedBy ? ` by ${s.updatedBy}` : ""}.` : "Nothing changed yet: these are the defaults."}
      >
        <div className="space-y-5 p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-advanced-rates={see === "rates" || undefined}>
            {see === "rates"
              ? RATE_FIELDS.map((f) => {
                  const raw = Number(form[f.key] ?? 0);
                  const shown = f.rupees ? raw / 100 : raw;
                  return (
                    <label key={f.key} className="grid content-start gap-1.5 text-sm">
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
                })
              : SETTING_FIELDS.filter((f) => f.group === see).map((f) => (
                  <label key={f.key} className="grid content-start gap-1.5 text-sm">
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
          {err && <ErrorBox message={err} />}
          <div className="flex flex-wrap gap-2">
            <Btn tone="primary" onClick={() => save()} busy={busy} disabled={!dirty}>
              Save settings
            </Btn>
            {dirty && <Btn onClick={() => setForm(s)}>Undo</Btn>}
          </div>
        </div>
      </Section>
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
    </>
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
  const groups = useMemo(() => [...new Set(o.features.map((f) => f.group))], [o.features]);
  const [group, setGroup] = useState(() => groups[0] ?? "all");
  const shown = o.features.filter((f) => group === "all" || f.group === group);
  const loses = (g: string) => o.features.some((f) => f.group === g && worstMargin(o.economics.margins, f.feature)?.loss);

  return (
    <>
      <Choices
        label="Show"
        value={group}
        onChange={setGroup}
        options={[
          ...groups.map((g) => ({ value: g, label: g, n: o.features.filter((f) => f.group === g).length, alert: loses(g) })),
          { value: "all", label: "Everything", n: o.features.length },
        ]}
      />
      <Section title={group === "all" ? "Everything" : group} sub="People never see this list.">
        <DataTable
          rows={shown}
          keyOf={(f) => f.feature}
          step={50}
          what="features"
          cols={[
            {
              label: "Feature",
              lead: true,
              cell: (f) => (
                <div title={f.about}>
                  <div className="font-semibold">{f.label}</div>
                  <div className="text-xs text-muted-foreground">{f.unit}</div>
                </div>
              ),
            },
            {
              label: "Credits",
              right: true,
              cell: (f) => (
                <>
                  <span className="font-semibold">{fmtCredits(f.credits)}</span>
                  {f.billing === "TOKENS" && (
                    <div className="text-xs text-muted-foreground" data-billed-by-tokens>
                      Charged by AI use
                    </div>
                  )}
                  {Object.entries(f.countries).map(([c, v]) => (
                    <div key={c} className="text-xs text-muted-foreground">{countryName(c)}: {fmtCredits(v)}</div>
                  ))}
                  {f.changed && <div className="text-xs text-muted-foreground">was {fmtCredits(f.defaultCredits)}</div>}
                </>
              ),
            },
            { label: "Costs us", right: true, cell: (f) => usd(f.costUsd) },
            {
              label: "We keep",
              right: true,
              cell: (f) => {
                const w = worstMargin(o.economics.margins, f.feature);
                return w ? (
                  <Pill tone={w.loss ? "bad" : w.warn ? "warn" : "ok"}>
                    {w.loss ? `Loses ${pct(-w.margin)}` : w.warn ? `Only ${pct(w.margin)}` : pct(w.margin)}
                  </Pill>
                ) : (
                  <span className="text-muted-foreground">—</span>
                );
              },
            },
            { label: "Change", right: true, cell: (f) => <Btn onClick={() => setEditing(f)} aria-label={`Change ${f.label}`}>Change</Btn> },
          ]}
        />
      </Section>
      <Explain title="How to read this list">
        <p>“Costs us” is our cost for one use. “We keep” is what's left of the cheapest credit we sell.</p>
        <p>
          Work marked “Charged by AI use” is charged for the AI it really uses, at the rate in Settings. Its number here
          is only the balance a person needs before it starts.
        </p>
      </Explain>
      {editing && <PriceDialog f={editing} run={run} onClose={() => setEditing(null)} />}
    </>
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
          <p className="px-tile px-4 py-3 text-[13px]">
            This is charged for the AI it really uses, at the rate in Settings. The number below is only the balance a
            person needs to start one.
          </p>
        )}
        <label className="grid content-start gap-1.5">
          <span className="font-medium">{f.billing === "TOKENS" ? "Credits needed to start" : "Credits, everywhere"}</span>
          <input className={inputCls} type="number" min={0} step={0.01} value={credits} onChange={(e) => setCredits(e.target.value)} />
        </label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {COUNTRIES.map((c) => (
            <label key={c} className="grid content-start gap-1.5">
              <span className="font-medium">Credits in {countryName(c)}</span>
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
        <p className="text-xs text-muted-foreground">India's own number is used there. Leave it empty to use the one above.</p>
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
              <RotateCcw className="h-4 w-4" aria-hidden /> Back to default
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
    <Section title="What each plan gives" sub="Every 30 days, when the plan is paid.">
      <DataTable
        rows={o.plans}
        keyOf={(p) => p.planKey}
        what="plans"
        cols={[
          {
            label: "Plan",
            lead: true,
            cell: (p) => (
              <span className="inline-flex flex-wrap items-center gap-2 font-semibold">
                {PLAN_LABEL[p.planKey as keyof typeof PLAN_LABEL] ?? p.planKey}
                {p.setByAdmin && <Pill tone="info">Changed</Pill>}
              </span>
            ),
          },
          { label: "Credits a month", right: true, cell: (p) => <span className="font-semibold">{fmtCredits(p.monthlyCredits)}</span> },
          { label: "Full mailboxes", right: true, cell: (p) => p.includedMailboxes },
          { label: "Change", right: true, cell: (p) => <Btn onClick={() => setEditing(p)} aria-label={`Change ${PLAN_LABEL[p.planKey as keyof typeof PLAN_LABEL] ?? p.planKey}`}>Change</Btn> },
        ]}
      />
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
        "Plan saved. New credits start with each account's next month.",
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
        <label className="grid content-start gap-1.5">
          <span className="font-medium">Credits every 30 days</span>
          <input className={inputCls} type="number" min={0} value={monthly} onChange={(e) => setMonthly(e.target.value)} />
        </label>
        <label className="grid content-start gap-1.5">
          <span className="font-medium">Full mailboxes included</span>
          <input className={inputCls} type="number" min={0} value={mailboxes} onChange={(e) => setMailboxes(e.target.value)} />
        </label>
        <p className="text-xs text-muted-foreground">
          More credits for the same price makes each credit cheaper: the profit check runs before saving. Fewer mailboxes applies
          within the hour: people with more than the new number keep the ones in use, and the rest are disconnected.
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
    <>
      <Section
        title="Top-up packs"
        action={
          <Btn tone="primary" onClick={() => setEditing({ pack: NEW_PACK, isNew: true })}>
            <Plus className="h-4 w-4" aria-hidden /> Add a pack
          </Btn>
        }
      >
        <DataTable
          rows={o.packs}
          keyOf={(p) => p.code}
          empty="No packs yet. Add one so people can buy extra credits."
          what="packs"
          cols={[
            {
              label: "Pack",
              lead: true,
              cell: (p) => (
                <>
                  <div className="font-semibold">{p.name}</div>
                  <div className="tech text-xs text-muted-foreground">{p.code}</div>
                </>
              ),
            },
            { label: "Credits", right: true, cell: (p) => <span className="font-semibold">{fmtCredits(p.credits)}</span> },
            { label: "Lasts", right: true, cell: (p) => `${p.validityDays} days` },
            {
              label: "Price in India",
              cell: (p) => (
                <span data-pack-price>
                  {p.india ? (
                    <span className="font-medium">{p.india.shown}</span>
                  ) : (
                    "—"
                  )}
                </span>
              ),
            },
            { label: "US", cell: (p) => <span data-pack-us>{p.us?.shown ?? "Not sold"}</span> },
            { label: "Saudi Arabia", cell: (p) => <span data-pack-sa>{p.sa?.shown ?? "Not sold"}</span> },
            { label: "On sale", cell: (p) => (p.active ? <Pill tone="ok">On sale</Pill> : <Pill>Off sale</Pill>) },
            {
              label: "Change",
              right: true,
              cell: (p) => (
                <span className="inline-flex gap-2">
                  <Btn onClick={() => setEditing({ pack: p, isNew: false })} aria-label={`Change ${p.name}`}>Change</Btn>
                  <Btn tone="danger" className="!px-3" onClick={() => setDeleting(p)} aria-label={`Delete ${p.name}`}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </Btn>
                </span>
              ),
            },
          ]}
        />
      </Section>
      <Explain title="How top-up prices work">
        <p>In India a pack&apos;s price is its credits times the top-up price in Settings. In the US and Saudi Arabia it is the price typed on the pack. No tax is added anywhere.</p>
        <p>It's a one-time Razorpay payment, so a pack needs no Razorpay plan.</p>
        <p>Taking a pack off sale or deleting it keeps the credits people already bought.</p>
      </Explain>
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
    </>
  );
}

/** "19" or "19.50" as typed, in cents or halalas. Empty is 0: not sold there. Null when it isn't a price. */
function minor(typed: string): number | null {
  const t = typed.trim();
  if (!t) return 0;
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(t)) return null;
  const n = Math.round(Number(t) * 100);
  return n >= 100 ? n : null;
}

/** "200 credits sell for ₹400.00." from the top-up rate. */
function packPriceLine(credits: number, paisePerCredit: number | undefined): string {
  if (!paisePerCredit || !(credits > 0)) return "";
  const rupees = (credits * paisePerCredit) / 100;
  return `${fmtCredits(credits)} credits sell for ₹${rupees.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.`;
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
  const [usd, setUsd] = useState(start.us ? String(start.us.totalMinor / 100) : "");
  const [sar, setSar] = useState(start.sa ? String(start.sa.totalMinor / 100) : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    const code = p.code.trim().toUpperCase();
    if (!/^[A-Z0-9_]{2,20}$/.test(code)) return setErr("Code: 2 to 20 capital letters, numbers or _.");
    if (!p.name.trim()) return setErr("Give it a name.");
    if (!(p.credits > 0)) return setErr("Credits must be more than 0.");
    if (!(p.validityDays > 0)) return setErr("It has to last at least a day.");
    const us = minor(usd);
    const sa = minor(sar);
    if (us === null) return setErr("US price: a number from 1, like 19. Leave it empty to not sell it there.");
    if (sa === null) return setErr("Saudi price: a number from 1, like 75. Leave it empty to not sell it there.");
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
            prices: { US: { amountMinor: us, currency: "USD" }, SA: { amountMinor: sa, currency: "SAR" } },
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
        <label className="grid content-start gap-1.5">
          <span className="font-medium">Code</span>
          <input className={inputCls} value={p.code} disabled={!isNew} onChange={(e) => setP({ ...p, code: e.target.value })} placeholder="MINI" />
        </label>
        <label className="grid content-start gap-1.5">
          <span className="font-medium">Name</span>
          <input className={inputCls} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} placeholder="Mini" />
        </label>
        <label className="grid content-start gap-1 sm:col-span-2">
          <span className="font-medium">Description</span>
          <input className={inputCls} value={p.description ?? ""} onChange={(e) => setP({ ...p, description: e.target.value })} />
        </label>
        <label className="grid content-start gap-1.5">
          <span className="font-medium">Credits</span>
          <input className={inputCls} type="number" min={1} value={p.credits} onChange={(e) => setP({ ...p, credits: Math.floor(Number(e.target.value) || 0) })} />
        </label>
        <label className="grid content-start gap-1.5">
          <span className="font-medium">Lasts (days)</span>
          <input className={inputCls} type="number" min={1} value={p.validityDays} onChange={(e) => setP({ ...p, validityDays: Math.floor(Number(e.target.value) || 0) })} />
        </label>
        <div className="space-y-1 sm:col-span-2" data-pack-price-note>
          <span className="font-medium">Price in India</span>
          <p className="text-xs text-muted-foreground">
            {packPriceLine(p.credits, topUpPaise)} Set by the top-up price in Settings, so there is nothing to type here
            and no Razorpay price id to add.
          </p>
        </div>
        <label className="grid content-start gap-1.5">
          <span className="font-medium">US price ($)</span>
          <input className={inputCls} inputMode="decimal" value={usd} onChange={(e) => setUsd(e.target.value)} placeholder="Empty: not sold there" />
        </label>
        <label className="grid content-start gap-1.5">
          <span className="font-medium">Saudi price (SAR)</span>
          <input className={inputCls} inputMode="decimal" value={sar} onChange={(e) => setSar(e.target.value)} placeholder="Empty: not sold there" />
        </label>
        <label className="grid content-start gap-1.5">
          <span className="font-medium">Order on the page</span>
          <input className={inputCls} type="number" value={p.sortOrder} onChange={(e) => setP({ ...p, sortOrder: Math.floor(Number(e.target.value) || 0) })} />
        </label>
        <label className="flex items-center gap-2 sm:col-span-2">
          <input type="checkbox" className="h-4 w-4" checked={p.active} onChange={(e) => setP({ ...p, active: e.target.checked })} />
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
