import { Fragment, useMemo, useState } from "react";
import { AlertTriangle, Plus, RotateCcw, Trash2 } from "lucide-react";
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
import { Btn, Confirm, Dialog, ErrorBox, fmtDate, inputCls, Loading, PageTitle, useLoad, useToast } from "@/components/admin/kit";

/* CREDITS: the whole price list in one place.

   Settings      credits on or off, Free's monthly credits, the profile bonus,
                 mailbox warning and grace days, the "running low" line
   Prices        each feature's credits (and a country's own), its cost to us,
                 and the margin at the cheapest credit we sell in each country
   Plans         monthly credits and included mailboxes per plan
   Packs         top-ups: add, change, take off sale, delete

   Every change applies within seconds, with no deploy. A change that would
   sell anything below cost is refused by the server; this page shows what
   would lose money and asks before saving it anyway. */

const COUNTRIES = ["IN", "US", "SA"] as const;
const CURRENCY_OF: Record<string, string> = { IN: "INR", US: "USD", SA: "SAR", DEFAULT: "USD" };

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
      <PageTitle
        title="Credits"
        sub="What each thing costs, what each plan and top-up gives, and whether we make money on all of it."
      >
        <Btn onClick={reload} busy={loading}>Refresh</Btn>
      </PageTitle>

      <Profit o={data} />
      <Settings s={data.settings} onSaved={(s) => setData({ ...data, settings: s })} />
      <Prices o={data} run={guarded.run} />
      <Plans o={data} run={guarded.run} />
      <Packs o={data} run={guarded.run} onChanged={setData} />
      {guarded.node}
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
              <p className="text-xs text-muted-foreground">Cheapest credit · {f.country}</p>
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
            Thin margin (under the warning line): {warn.map((m) => `${m.feature} in ${m.country} (${pct(m.margin)})`).join(", ")}.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          A credit is worth the least when bought in the cheapest plan or pack per credit in a country. Every price is
          checked against that, so a feature makes money however its credits were bought.
        </p>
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

function Settings({ s, onSaved }: { s: CreditSettings; onSaved: (s: CreditSettings) => void }) {
  const [form, setForm] = useState<CreditSettings>(s);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const toast = useToast();
  const dirty = JSON.stringify(form) !== JSON.stringify(s);

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const saved = await adminCreditsApi.saveSettings(form);
      onSaved(saved);
      setForm(saved);
      toast.show("Settings saved.");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title="Settings"
      action={
        <span className="text-[11px] text-muted-foreground">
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
        {err && <ErrorBox message={err} />}
        <div className="flex gap-2">
          <Btn tone="primary" onClick={save} busy={busy} disabled={!dirty}>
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
      {toast.node}
    </Section>
  );
}

// ── prices ───────────────────────────────────────────────────────────────

type Run = (save: (allowLoss: boolean) => Promise<CreditsOverview>, done: string) => Promise<void>;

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
    <Section title="What each thing costs" action={<span className="text-[11px] text-muted-foreground">credits per unit</span>}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <Th>Feature</Th>
              <Th className="text-right">Credits</Th>
              <Th>By country</Th>
              <Th className="text-right">Costs us</Th>
              <Th className="text-right">Worst margin</Th>
              <Th> </Th>
            </tr>
          </thead>
          <tbody>
            {groups.map(([group, rows]) => (
              <Fragment key={group}>
                <tr className="bg-muted/40">
                  <Td colSpan={6} className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {group}
                  </Td>
                </tr>
                {rows.map((f) => {
                  const w = worstMargin(o.economics.margins, f.feature);
                  return (
                    <tr key={f.feature} className="border-b last:border-0">
                      <Td>
                        <div className="font-medium">{f.label}</div>
                        <div className="text-xs text-muted-foreground">{f.unit} · {f.about}</div>
                      </Td>
                      <Td className="text-right tabular-nums">
                        {fmtCredits(f.credits)}
                        {f.changed && <div className="text-[11px] text-muted-foreground">default {fmtCredits(f.defaultCredits)}</div>}
                      </Td>
                      <Td className="text-xs">
                        {Object.keys(f.countries).length
                          ? Object.entries(f.countries).map(([c, v]) => `${c} ${fmtCredits(v)}`).join(" · ")
                          : <span className="text-muted-foreground">same everywhere</span>}
                      </Td>
                      <Td className="text-right tabular-nums">{usd(f.costUsd)}</Td>
                      <Td className="text-right">
                        {w ? (
                          <Pill tone={w.loss ? "bad" : w.warn ? "warn" : "ok"}>
                            {pct(w.margin)} {w.country}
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
        <label className="block space-y-1">
          <span className="font-medium">Credits, everywhere</span>
          <input className={inputCls} type="number" min={0} step={0.01} value={credits} onChange={(e) => setCredits(e.target.value)} />
        </label>
        <p className="text-xs text-muted-foreground">A country's own price replaces it there. Blank: the price above.</p>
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
    <Section title="What each plan gives" action={<span className="text-[11px] text-muted-foreground">every 30 days, when the plan is paid</span>}>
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
  prices: {},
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
              <Th>Prices (before tax)</Th>
              <Th>On sale</Th>
              <Th> </Th>
            </tr>
          </thead>
          <tbody>
            {o.packs.map((p) => (
              <tr key={p.code} className="border-b last:border-0">
                <Td>
                  <div className="font-medium">{p.name}</div>
                  <div className="text-xs text-muted-foreground">{p.code}</div>
                </Td>
                <Td className="text-right tabular-nums">{fmtCredits(p.credits)}</Td>
                <Td className="text-right tabular-nums">{p.validityDays} days</Td>
                <Td className="text-xs">
                  {Object.entries(p.prices ?? {})
                    .map(([c, v]) => `${c} ${(v.amountMinor / 100).toLocaleString()} ${v.currency}`)
                    .join(" · ") || "—"}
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
      <p className="px-4 pb-3 text-xs text-muted-foreground">
        Indian prices are before 18% GST, which checkout adds. Taking a pack off sale keeps the credits people already
        bought; deleting it does too.
      </p>
      {editing && <PackDialog start={editing.pack} isNew={editing.isNew} run={run} onClose={() => setEditing(null)} />}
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

function PackDialog({ start, isNew, run, onClose }: { start: CreditPack; isNew: boolean; run: Run; onClose: () => void }) {
  const [p, setP] = useState<CreditPack>(start);
  const [prices, setPrices] = useState<Record<string, string>>(
    Object.fromEntries(
      [...COUNTRIES, "DEFAULT"].map((c) => [c, p.prices?.[c] ? String(p.prices[c].amountMinor / 100) : ""]),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    const code = p.code.trim().toUpperCase();
    if (!/^[A-Z0-9_]{2,20}$/.test(code)) return setErr("Code: 2 to 20 capital letters, numbers or _.");
    if (!p.name.trim()) return setErr("Give it a name.");
    if (!(p.credits > 0)) return setErr("Credits must be more than 0.");
    const out: Record<string, { amountMinor: number; currency: string }> = {};
    for (const [c, v] of Object.entries(prices)) {
      if (v.trim() === "") continue;
      const amount = Number(v);
      if (!(amount > 0)) return setErr(`${c}: a price above 0, or blank.`);
      out[c] = { amountMinor: Math.round(amount * 100), currency: CURRENCY_OF[c] };
    }
    if (!Object.keys(out).length) return setErr("Add a price for at least one country.");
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
            prices: out,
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
        {[...COUNTRIES, "DEFAULT"].map((c) => (
          <label key={c} className="space-y-1">
            <span className="font-medium">
              {c === "DEFAULT" ? "Everywhere else" : c} ({CURRENCY_OF[c]})
            </span>
            <input
              className={inputCls}
              type="number"
              min={0}
              step={0.01}
              value={prices[c]}
              onChange={(e) => setPrices({ ...prices, [c]: e.target.value })}
            />
          </label>
        ))}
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
