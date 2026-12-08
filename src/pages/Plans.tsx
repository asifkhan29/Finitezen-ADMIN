import { useState } from "react";
import { ChevronDown, Pencil, Users as UsersIcon } from "lucide-react";
import { Pill } from "@/components/admin/primitives";
import { adminApi, PLAN_LABEL, PlanView, RegionalPrice } from "@/components/admin/api/adminApi";
import { Btn, Confirm, Dialog, ErrorBox, inputCls, Loading, money, num, PageTitle, useLoad, useToast } from "@/components/admin/kit";

/**
 * Country prices: people in these countries see and pay their own price; everyone
 * else, and anyone already paying in another currency, pays the main price.
 * The suggestions are from docs/plan-costs.md ("Prices by country", December
 * 2026): India the cheapest, then Saudi Arabia, then the US (the main price),
 * each high enough that a customer using half of every limit doesn't cost more
 * than they pay. Freelancer Pro in India stays at ₹1,999 and comes with about a
 * fifth less of each limit (PlanLimits on the server). They are only hints:
 * nothing changes until a price is saved here with its Stripe price.
 */
const COUNTRIES: { code: string; label: string; currency: string }[] = [
  { code: "IN", label: "India", currency: "inr" },
  { code: "SA", label: "Saudi Arabia", currency: "sar" },
];
const SUGGESTED: Record<string, Record<string, string>> = {
  FREELANCER_PRO: { US: "39", IN: "1999", SA: "129" },
  FREELANCER_ELITE: { US: "79", IN: "4999", SA: "249" },
  AGENCY_PRO: { US: "149", IN: "8999", SA: "449" },
  AGENCY_ELITE: { US: "399", IN: "18999", SA: "1099" },
};
/** What a country's price comes with, when it isn't the plan's own limits. */
const COUNTRY_NOTE: Record<string, Record<string, string>> = {
  FREELANCER_PRO: {
    IN: "Freelancer Pro in India comes with India limits: 1,600 CVs a month; 16 AI searches, 16 emails and 40 ANIE messages a day; 4 AI interviews, 160 agent emails and 8 agent interviews a month.",
  },
};

/**
 * The plans: what they cost, whether they're on sale, and their limits (limits are set in code).
 * Free, Freelancer Pro and Freelancer Elite are sold; Agency Pro, Agency Elite and Company are
 * coming soon: named, priced and given by an admin, but the server won't put them on sale yet.
 */
export function Plans() {
  const { data, error, loading, reload, setData } = useLoad(() => adminApi.plans(), []);
  const [editing, setEditing] = useState<PlanView | null>(null);
  const [saleFor, setSaleFor] = useState<PlanView | null>(null);
  const toast = useToast();

  const replace = (p: PlanView) => setData((all) => (all || []).map((x) => (x.planKey === p.planKey ? p : x)));

  return (
    <div className="space-y-4">
      <PageTitle title="Plans" sub="Names, prices and whether each plan can be bought. Limits are set in code and shown here to read." />
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data ? (
        <Loading label="Loading plans…" />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {(data || []).map((p) => (
            <PlanCard key={p.planKey} p={p} onEdit={() => setEditing(p)} onSale={() => setSaleFor(p)} />
          ))}
        </div>
      )}

      {editing && (
        <EditPlan
          plan={editing}
          onClose={() => setEditing(null)}
          onSaved={(p) => {
            replace(p);
            toast.show(`${p.name || PLAN_LABEL[p.planKey]} saved.`);
          }}
        />
      )}
      {saleFor && (
        <Confirm
          title={saleFor.active ? `Take ${saleFor.name || PLAN_LABEL[saleFor.planKey]} off sale?` : `Put ${saleFor.name || PLAN_LABEL[saleFor.planKey]} on sale?`}
          body={
            saleFor.active
              ? "It disappears from the Plans page and can't be bought. The people already on it keep it."
              : "It shows on the Plans page and can be bought. For a paid plan the Stripe price is checked first."
          }
          confirmLabel={saleFor.active ? "Take off sale" : "Put on sale"}
          danger={saleFor.active}
          onConfirm={() =>
            adminApi.setOnSale(saleFor.planKey, !saleFor.active).then((p) => {
              replace(p);
              toast.show(p.active ? "On sale." : "Off sale.");
            })
          }
          onClose={() => setSaleFor(null)}
        />
      )}
      {toast.node}
    </div>
  );
}

function PlanCard({ p, onEdit, onSale }: { p: PlanView; onEdit: () => void; onSale: () => void }) {
  const [open, setOpen] = useState(false);
  const free = p.planKey === "FREE";
  return (
    <div className="flex flex-col rounded-xl border bg-card p-4 shadow-[var(--shadow-card)]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold">{p.name || PLAN_LABEL[p.planKey]}</h2>
            {p.recommended && <Pill tone="info">Recommended</Pill>}
            {p.comingSoon && <Pill tone="warn">Coming soon</Pill>}
          </div>
          {p.subtitle && <p className="text-xs text-muted-foreground">{p.subtitle}</p>}
        </div>
        {p.onSale ? <Pill tone="ok">On sale</Pill> : !p.exists ? <Pill tone="muted">Not set up</Pill> : <Pill tone={p.comingSoon ? "muted" : "warn"}>Not on sale</Pill>}
      </div>

      <div className="mt-3 text-2xl font-semibold tabular-nums">
        {free ? "Free" : p.amountCents ? money(p.amountCents, p.currency) : "No price"}
        {!free && p.amountCents ? <span className="text-sm font-normal text-muted-foreground"> / month</span> : null}
      </div>
      {p.listPriceLabel && <div className="text-xs text-muted-foreground">Shown as {p.listPriceLabel}</div>}
      {!free && Object.keys(p.regionalPrices || {}).length > 0 && (
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
          {Object.entries(p.regionalPrices || {}).map(([code, r]) => (
            <span key={code} className="tabular-nums" title={[r.stripePriceId, r.razorpayPlanId].filter(Boolean).join(" · ")}>
              {COUNTRIES.find((c) => c.code === code)?.label || code} {money(r.amountCents, r.currency)}
              {r.razorpayPlanId ? " · Razorpay" : ""}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1"><UsersIcon className="h-3.5 w-3.5" /> {num(p.subscribers)} on it now</span>
        {!free && <span className="max-w-full truncate font-mono" title={p.stripePriceId || ""}>{p.stripePriceId || "no Stripe price"}</span>}
      </div>
      {!free && p.active && !p.onSale && (
        <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">Switched on, but it needs a Stripe price and an amount before anyone can buy it.</p>
      )}

      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-3 inline-flex items-center gap-1 self-start text-xs font-medium text-primary hover:underline">
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} /> {open ? "Hide limits" : "See limits"}
      </button>
      {open && (
        <div className="mt-2 space-y-3 rounded-lg bg-muted/40 p-3 text-xs">
          {p.limits.map((g) => (
            <div key={g.title}>
              <div className="font-medium">{g.title}</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
                {g.items.map((i) => <li key={i}>{i}</li>)}
              </ul>
            </div>
          ))}
        </div>
      )}

      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <Btn onClick={onEdit}><Pencil className="h-3.5 w-3.5" /> Edit</Btn>
        {!free && (p.exists || p.active) && !(p.comingSoon && !p.active) && (
          <Btn tone={p.active ? "danger" : "primary"} onClick={onSale}>{p.active ? "Take off sale" : "Put on sale"}</Btn>
        )}
      </div>
      {p.comingSoon && !p.active && (
        <p className="mt-2 text-[11px] text-muted-foreground">Coming soon: you can name and price it, or give it to someone, but it can't go on sale until it opens.</p>
      )}
    </div>
  );
}

function EditPlan({ plan, onClose, onSaved }: { plan: PlanView; onClose: () => void; onSaved: (p: PlanView) => void }) {
  const free = plan.planKey === "FREE";
  const [f, setF] = useState({
    name: plan.name || PLAN_LABEL[plan.planKey] || "",
    subtitle: plan.subtitle || "",
    description: plan.description || "",
    price: plan.amountCents != null ? (plan.amountCents / 100).toFixed(2) : "",
    currency: (plan.currency || "usd").toLowerCase(),
    listPriceLabel: plan.listPriceLabel || "",
    stripePriceId: plan.stripePriceId || "",
    recommended: plan.recommended,
  });
  const [regional, setRegional] = useState<Record<string, { price: string; currency: string; stripePriceId: string; razorpayPlanId: string }>>(() =>
    Object.fromEntries(
      COUNTRIES.map((c) => {
        const r = plan.regionalPrices?.[c.code];
        return [c.code, {
          price: r?.amountCents != null ? (r.amountCents / 100).toFixed(2) : "",
          currency: (r?.currency || c.currency).toLowerCase(),
          stripePriceId: r?.stripePriceId || "",
          razorpayPlanId: r?.razorpayPlanId || "",
        }];
      }),
    ),
  );
  const setCountry = (code: string, k: "price" | "currency" | "stripePriceId" | "razorpayPlanId") => (e: React.ChangeEvent<HTMLInputElement>) =>
    setRegional((v) => ({ ...v, [code]: { ...v[code], [k]: e.target.value } }));
  const [skip, setSkip] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((v) => ({ ...v, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cents = f.price.trim() === "" ? null : Math.round(Number(f.price) * 100);
    if (cents !== null && (!isFinite(cents) || cents < 0)) {
      setErr("The price should be a number, like 19 or 19.99.");
      return;
    }
    const countryPrices: Record<string, RegionalPrice> = {};
    for (const c of COUNTRIES) {
      const r = regional[c.code];
      if (r.price.trim() === "" && r.stripePriceId.trim() === "" && r.razorpayPlanId.trim() === "") continue; // no price for this country
      const rc = Math.round(Number(r.price) * 100);
      if (r.price.trim() === "" || !isFinite(rc) || rc <= 0) {
        setErr(`The price for ${c.label} should be a number above zero, like ${SUGGESTED[plan.planKey]?.[c.code] || "1999"}.`);
        return;
      }
      countryPrices[c.code] = {
        amountCents: rc,
        currency: r.currency.trim().toLowerCase(),
        stripePriceId: r.stripePriceId.trim() || null,
        razorpayPlanId: r.razorpayPlanId.trim() || null,
      };
    }
    setBusy(true);
    setErr(null);
    try {
      const saved = await adminApi.savePlan(plan.planKey, {
        name: f.name.trim() || null,
        subtitle: f.subtitle.trim() || null,
        description: f.description.trim() || null,
        amountCents: free ? null : cents,
        currency: free ? null : f.currency.trim().toLowerCase() || "usd",
        listPriceLabel: f.listPriceLabel.trim() || null,
        stripePriceId: free ? null : f.stripePriceId.trim() || null,
        recommended: f.recommended,
        skipStripeCheck: skip,
        regionalPrices: free ? null : countryPrices,
      });
      onSaved(saved);
      onClose();
    } catch (e: any) {
      setErr(e?.message || "That didn't save.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title={`Edit ${plan.name || PLAN_LABEL[plan.planKey]}`} onClose={busy ? () => {} : onClose} wide>
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
        <Field label="Name"><input className={inputCls} value={f.name} onChange={set("name")} maxLength={60} /></Field>
        <Field label="Short line under the name"><input className={inputCls} value={f.subtitle} onChange={set("subtitle")} maxLength={120} placeholder="e.g. Solo recruiter" /></Field>
        <div className="sm:col-span-2">
          <Field label="Description"><textarea className={`${inputCls} min-h-20`} value={f.description} onChange={set("description")} maxLength={500} /></Field>
        </div>
        {!free && (
          <>
            <Field
              label="Price per month"
              hint={`What Stripe charges, e.g. 19 or 19.99.${SUGGESTED[plan.planKey] ? ` Suggested ${SUGGESTED[plan.planKey].US} USD.` : ""}`}
            >
              <div className="flex gap-2">
                <input className={inputCls} inputMode="decimal" value={f.price} onChange={set("price")} placeholder="19" />
                <input className={`${inputCls} w-20 uppercase`} value={f.currency} onChange={set("currency")} maxLength={3} aria-label="Currency" />
              </div>
            </Field>
            <Field label="Stripe price id" hint="Starts with price_. Must be monthly and match the price above.">
              <input className={`${inputCls} font-mono`} value={f.stripePriceId} onChange={set("stripePriceId")} placeholder="price_…" />
            </Field>
          </>
        )}
        {!free && (
          <fieldset className="min-w-0 space-y-3 rounded-lg border p-3 sm:col-span-2">
            <legend className="px-1 text-xs font-medium text-muted-foreground">Prices by country (optional)</legend>
            <p className="text-[11px] text-muted-foreground">
              People who signed up in these countries see and pay this price. Everyone else, and anyone already paying in
              another currency, pays the main price. Each needs its own monthly Stripe price in that currency - or, for
              India, a Razorpay plan (UPI AutoPay, cards, netbanking), which is used first when the server has
              Razorpay keys. Leave a country empty to use the main price there.
            </p>
            {COUNTRIES.map((c) => (
              <div key={c.code} className="grid grid-cols-1 gap-2 sm:grid-cols-[8rem_1fr_1fr] sm:items-start">
                <div className="text-sm font-medium sm:pt-8">{c.label}</div>
                <Field label="Price per month" hint={SUGGESTED[plan.planKey] ? `Suggested ${SUGGESTED[plan.planKey][c.code]} ${c.currency.toUpperCase()}.${COUNTRY_NOTE[plan.planKey]?.[c.code] ? ` ${COUNTRY_NOTE[plan.planKey][c.code]}` : ""}` : undefined}>
                  <div className="flex gap-2">
                    <input className={inputCls} inputMode="decimal" value={regional[c.code].price} onChange={setCountry(c.code, "price")} placeholder={SUGGESTED[plan.planKey]?.[c.code] || ""} aria-label={`Price for ${c.label}`} />
                    <input className={`${inputCls} w-20 uppercase`} value={regional[c.code].currency} onChange={setCountry(c.code, "currency")} maxLength={3} aria-label={`Currency for ${c.label}`} />
                  </div>
                </Field>
                <div className="min-w-0 space-y-2">
                  <Field label="Stripe price id" hint={c.code === "IN" ? "Optional when a Razorpay plan is set." : "Monthly, in that currency."}>
                    <input className={`${inputCls} font-mono`} value={regional[c.code].stripePriceId} onChange={setCountry(c.code, "stripePriceId")} placeholder="price_…" aria-label={`Stripe price for ${c.label}`} />
                  </Field>
                  {c.code === "IN" && (
                    <Field label="Razorpay plan id" hint="From Razorpay, Subscriptions, Plans: monthly, INR, the same amount.">
                      <input className={`${inputCls} font-mono`} value={regional[c.code].razorpayPlanId} onChange={setCountry(c.code, "razorpayPlanId")} placeholder="plan_…" aria-label={`Razorpay plan for ${c.label}`} />
                    </Field>
                  )}
                </div>
              </div>
            ))}
          </fieldset>
        )}
        <Field label="Price shown instead (optional)" hint="Only for the main price. Leave empty to show the price.">
          <input className={inputCls} value={f.listPriceLabel} onChange={set("listPriceLabel")} maxLength={30} />
        </Field>
        <label className="flex items-center gap-2 self-end text-xs">
          <input type="checkbox" checked={f.recommended} onChange={set("recommended")} /> Mark as recommended
        </label>
        {!free && (
          <label className="flex items-start gap-2 text-xs text-muted-foreground sm:col-span-2">
            <input type="checkbox" className="mt-0.5" checked={skip} onChange={(e) => setSkip(e.target.checked)} />
            Save without checking the price with Stripe and Razorpay (only if they're down)
          </label>
        )}
        {err && <div className="sm:col-span-2"><ErrorBox message={err} /></div>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Btn type="button" onClick={onClose} disabled={busy}>Cancel</Btn>
          <Btn type="submit" tone="primary" busy={busy}>Save</Btn>
        </div>
      </form>
    </Dialog>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  );
}
