import { Explain } from "@/components/admin/guide";
import { useState } from "react";
import { ChevronDown, Pencil, Plus, Trash2, Users as UsersIcon } from "lucide-react";
import { Pill } from "@/components/admin/primitives";
import {
  adminApi,
  GRANTABLE,
  newPlanKeyProblem,
  PLAN_LABEL,
  planKeyFromName,
  PlanView,
  RegionalPrice,
} from "@/components/admin/api/adminApi";
import { Btn, Confirm, Dialog, ErrorBox, inputCls, Loading, money, num, PageTitle, Select, useLoad, useToast } from "@/components/admin/kit";

/**
 * Country prices: people in these countries see and pay their own price; everyone
 * else, and anyone already paying in another currency, pays the main price.
 * The suggestions are the pricing sheet's (the December 2026 pricing PDFs for
 * India, the US and Saudi Arabia), checked against our costs in docs/credits.md:
 * every plan keeps money in every country even with all its credits spent on
 * the dearest work. Yearly is ten months' price ("2 months free"). They are
 * only hints: nothing changes until a price is saved here with its Stripe price
 * or Razorpay plan.
 */
const COUNTRIES: { code: string; label: string; currency: string }[] = [
  { code: "IN", label: "India", currency: "inr" },
  { code: "SA", label: "Saudi Arabia", currency: "sar" },
];
const SUGGESTED: Record<string, Record<string, string>> = {
  // India: the pricing sheet's ₹1,499 / ₹3,499 / ₹6,999 before GST (back on
  // 19 December 2026). US and Saudi: the 15 December prices (docs/pricing-india-report.md).
  // A plan on sale at an old amount keeps it until its new Stripe price /
  // Razorpay plan is saved here.
  FREELANCER_PRO: { US: "59", IN: "1499", SA: "199" }, // Starter
  FREELANCER_ELITE: { US: "119", IN: "3499", SA: "419" }, // Growth
  AGENCY_PRO: { US: "239", IN: "6999", SA: "849" }, // Agency
};
/** Billed yearly: ten months' price for twelve. */
const SUGGESTED_YEARLY: Record<string, Record<string, string>> = Object.fromEntries(
  Object.entries(SUGGESTED).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([c, p]) => [c, String(Number(p) * 10)]))]),
);
/** What a country's price comes with, when it isn't the plan's own limits. */
const COUNTRY_NOTE: Record<string, Record<string, string>> = {};

/**
 * The plans: what they cost, whether they're on sale, and their limits (limits are set in code).
 * The pricing sheet's plans are sold: Free Forever, Starter, Growth and Agency, each monthly or
 * yearly. Taking one off sale takes it off the website and the checkout; people on it keep it.
 *
 * RETIRED PLANS: Lite, Agency Elite and Company aren't on the sheet. The server lists one only
 * while it has a row or people on it, under "No longer sold". Remove takes it away for good:
 * anyone on it through a grant or the launch month is moved to the plan picked here, keeping
 * their dates; while anyone pays for it through Stripe or Razorpay it stays, and the card says why.
 *
 * ADDED PLANS (Dec 2026): "Add a plan" makes a new plan with its own key, name and prices
 * that works like Starter, Growth or Agency (its limits). It starts off sale; Edit gives it its
 * prices, then Put on sale. It can be removed only while nobody has, had or paid for it and
 * it was never on sale - otherwise it stays, off sale, and the card says why.
 */
export function Plans() {
  const { data, error, loading, reload, setData } = useLoad(() => adminApi.plans(), []);
  const [editing, setEditing] = useState<PlanView | null>(null);
  const [saleFor, setSaleFor] = useState<PlanView | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleteFor, setDeleteFor] = useState<PlanView | null>(null);
  const [razorpayFor, setRazorpayFor] = useState<PlanView | null>(null);
  const toast = useToast();

  const replace = (p: PlanView) => setData((all) => (all || []).map((x) => (x.planKey === p.planKey ? p : x)));
  const all = data || [];
  const sold = all.filter((p) => !p.retired);
  const retired = all.filter((p) => p.retired);
  const card = (p: PlanView) => (
    <PlanCard
      key={p.planKey}
      p={p}
      onEdit={() => setEditing(p)}
      onSale={() => setSaleFor(p)}
      onDelete={() => setDeleteFor(p)}
      onRazorpay={() => setRazorpayFor(p)}
    />
  );

  return (
    <div className="space-y-4">
      <PageTitle title="Plans">
        <Btn tone="primary" onClick={() => setAdding(true)}>
          <Plus className="h-3.5 w-3.5" /> Add a plan
        </Btn>
      </PageTitle>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data ? (
        <Loading label="Loading plans…" />
      ) : (
        <>
          <BuyableNote plans={sold} />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" data-plans="sold">
            {sold.map(card)}
          </div>
          {retired.length > 0 && (
            <section aria-labelledby="retired-plans" className="space-y-3 pt-2" data-plans="retired">
              <div>
                <h2 id="retired-plans" className="text-sm font-semibold">No longer sold</h2>
                <p className="text-xs text-muted-foreground">Nobody can buy these. They stay here while someone is still on one.</p>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{retired.map(card)}</div>
            </section>
          )}
        </>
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
              ? "It disappears from the website and the in-app plans page, and can't be bought. The people already on it keep it."
              : "It shows on the website and the in-app plans page, and can be bought. For a paid plan the Stripe price is checked first."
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
      {razorpayFor && (
        <Confirm
          title={`Make India's Razorpay plans for ${razorpayFor.name || PLAN_LABEL[razorpayFor.planKey]}?`}
          body={<RazorpayPlansBody p={razorpayFor} />}
          confirmLabel="Make plans"
          onConfirm={() =>
            adminApi.makeRazorpayPlans(razorpayFor.planKey).then((p) => {
              replace(p);
              toast.show(`${p.name || PLAN_LABEL[p.planKey]} can now be paid through Razorpay in India.`);
            })
          }
          onClose={() => {
            // A failed second plan still saved the first one: show what is saved now.
            reload();
            setRazorpayFor(null);
          }}
        />
      )}
      {adding && (
        <AddPlan
          taken={(data || []).map((p) => p.name || "")}
          onClose={() => setAdding(false)}
          onAdded={(p) => {
            reload();
            toast.show(`${p.name} added, off sale. Give it its prices, then put it on sale.`);
            setEditing(p);
          }}
        />
      )}
      {deleteFor && (
        <RemovePlan
          plan={deleteFor}
          targets={sold.filter((p) => p.planKey !== "FREE" && !p.comingSoon && p.planKey !== deleteFor.planKey)}
          onClose={() => setDeleteFor(null)}
          onRemoved={(message) => {
            reload();
            toast.show(message);
          }}
        />
      )}
      {toast.node}
    </div>
  );
}

/** The plans a new plan can work like: the sheet's paid plans (not Free, not the test user). */
const BASES = GRANTABLE.map((k) => ({ value: k, label: PLAN_LABEL[k] }));

/**
 * Removing a plan. An added plan nobody ever had goes at once. A retired plan
 * (Lite, Agency Elite, Company) first moves the people on it through a grant
 * or the launch month to the plan picked here, keeping their end dates.
 */
function RemovePlan({
  plan,
  targets,
  onClose,
  onRemoved,
}: {
  plan: PlanView;
  targets: PlanView[];
  onClose: () => void;
  onRemoved: (message: string) => void;
}) {
  const name = plan.name || PLAN_LABEL[plan.planKey] || plan.planKey;
  const people = plan.subscribers || 0;
  const [moveTo, setMoveTo] = useState<string>(() => targets.find((t) => t.planKey === "FREELANCER_PRO")?.planKey || targets[0]?.planKey || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await adminApi.deletePlan(plan.planKey, people > 0 ? moveTo : undefined);
      const moved = r.moved || 0;
      onRemoved(
        moved > 0
          ? `${name} removed. ${moved === 1 ? "1 person" : `${moved} people`} moved to ${r.movedToName || PLAN_LABEL[r.movedTo || ""] || r.movedTo}.`
          : `${name} removed.`,
      );
      onClose();
    } catch (e: any) {
      setErr(e?.message || "The plan wasn't removed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title={`Remove ${name}?`} onClose={busy ? () => {} : onClose}>
      <div className="space-y-3 text-sm" data-remove-plan={plan.planKey}>
        {plan.retired ? (
          <p className="text-muted-foreground">
            {name} isn&apos;t on the pricing sheet. Removing it takes it off this page for good; nothing can show, sell or
            give it again. Its old limits stay in the code, so past records still read right.
          </p>
        ) : (
          <p className="text-muted-foreground">
            Nobody has it or had it, nobody paid for it, and it was never on sale, so nobody is affected. You can add a plan
            with the same key again later.
          </p>
        )}
        {people > 0 && (
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">
              {people === 1 ? "1 person is" : `${num(people)} people are`} on it through a grant or the launch month. Move
              them to
            </span>
            <Select
              label="Move them to"
              value={moveTo}
              onChange={setMoveTo}
              className="mt-1 w-full text-sm"
              options={targets.map((t) => ({
                value: t.planKey,
                label: `${t.name || PLAN_LABEL[t.planKey]}${t.added ? ` (works like ${t.baseName || PLAN_LABEL[t.baseTier || ""]})` : ""}`,
              }))}
            />
            <span className="mt-1 block text-xs text-muted-foreground">
              They keep their end dates and aren&apos;t emailed. A smaller plan pauses any autopilot roles it can&apos;t run.
            </span>
          </label>
        )}
        {err && <ErrorBox message={err} />}
        <div className="flex justify-end gap-2 pt-1">
          <Btn type="button" onClick={onClose} disabled={busy}>
            Cancel
          </Btn>
          <Btn type="button" tone="danger" busy={busy} disabled={people > 0 && !moveTo} onClick={remove}>
            <Trash2 className="h-3.5 w-3.5" /> {people > 0 ? "Move them and remove" : "Remove plan"}
          </Btn>
        </div>
      </div>
    </Dialog>
  );
}

/** A new plan: its name and key, and which built-in plan's limits it has. */
function AddPlan({ taken, onClose, onAdded }: { taken: string[]; onClose: () => void; onAdded: (p: PlanView) => void }) {
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [keyTouched, setKeyTouched] = useState(false);
  const [base, setBase] = useState<string>("FREELANCER_PRO");
  const [subtitle, setSubtitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const shownKey = keyTouched ? key : planKeyFromName(name);
  const keyProblem = shownKey ? newPlanKeyProblem(shownKey) : null;
  // The plans' names now, and the built-in plans' own names (the server refuses those too).
  const nameTaken =
    name.trim() !== "" &&
    [...taken, ...Object.values(PLAN_LABEL)].some((t) => !!t && t.trim().toLowerCase() === name.trim().toLowerCase());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErr("Give the plan a name.");
    if (nameTaken) return setErr(`Another plan is already called "${name.trim()}". Give this one its own name.`);
    if (!shownKey || keyProblem) return setErr(keyProblem || "Give the plan a key.");
    setBusy(true);
    setErr(null);
    try {
      const p = await adminApi.createPlan({
        planKey: shownKey,
        baseTier: base,
        name: name.trim(),
        subtitle: subtitle.trim() || null,
        description: description.trim() || null,
      });
      onAdded(p);
      onClose();
    } catch (e: any) {
      setErr(e?.message || "That plan wasn't added.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title="Add a plan" onClose={busy ? () => {} : onClose} wide>
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
        <p className="text-xs text-muted-foreground sm:col-span-2">
          A new plan works like one of the plans below: it has that plan&apos;s limits, set in code. It gets its own
          name and prices, and starts off sale. Next you give it its prices, then put it on sale.
        </p>
        <Field label="Name" hint={nameTaken ? "Another plan already has this name." : "What customers see, e.g. Growth Special."}>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required autoFocus aria-label="Plan name" />
        </Field>
        <Field
          label="Key"
          hint={keyProblem || "Used in payments and reports; can't be changed later. Made from the name."}
        >
          <input
            className={`${inputCls} font-mono uppercase`}
            value={shownKey}
            onChange={(e) => {
              setKeyTouched(true);
              setKey(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_").slice(0, 40));
            }}
            maxLength={40}
            aria-invalid={!!keyProblem}
            aria-label="Plan key"
            placeholder="SOLO_PRO_YEARLY"
          />
        </Field>
        <label className="block min-w-0 sm:col-span-2">
          <span className="text-xs font-medium text-muted-foreground">Works like (its limits)</span>
          <Select label="Works like" value={base} onChange={setBase} options={BASES} className="mt-1 w-full text-sm" />
          <span className="mt-1 block text-xs text-muted-foreground">
            The same mailboxes, sign-ins, autopilot and credits as that plan.
          </span>
        </label>
        <Field label="Short line under the name (optional)">
          <input className={inputCls} value={subtitle} onChange={(e) => setSubtitle(e.target.value)} maxLength={80} aria-label="Short line" />
        </Field>
        <Field label="Description (optional)">
          <input className={inputCls} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} aria-label="Description" />
        </Field>
        {err && <div className="sm:col-span-2"><ErrorBox message={err} /></div>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Btn type="button" onClick={onClose} disabled={busy}>Cancel</Btn>
          <Btn type="submit" tone="primary" busy={busy}>Add plan</Btn>
        </div>
      </form>
    </Dialog>
  );
}

/** India's price still needs a Razorpay plan: monthly, or yearly when it has a price per year. */
function razorpayPlansMissing(p: PlanView): { monthly: boolean; yearly: boolean } {
  const r = p.regionalPrices?.IN;
  if (p.planKey === "FREE" || !r || !r.amountCents || (r.currency || "").toLowerCase() !== "inr") return { monthly: false, yearly: false };
  return { monthly: !r.razorpayPlanId, yearly: !!r.yearlyAmountCents && !r.yearlyRazorpayPlanId };
}

/** India's prices are before 18% GST; a Razorpay plan charges the price with GST (IndiaGst on the server). */
const INDIA_GST = 18;
function withGst(paise: number): number {
  return Math.round((paise * (100 + INDIA_GST)) / 100);
}

function RazorpayPlansBody({ p }: { p: PlanView }) {
  const r = p.regionalPrices?.IN;
  const need = razorpayPlansMissing(p);
  const parts = [
    need.monthly && r?.amountCents
      ? `a monthly plan at ${money(withGst(r.amountCents), "inr")} (${money(r.amountCents, "inr")} + ${INDIA_GST}% GST)`
      : null,
    need.yearly && r?.yearlyAmountCents
      ? `a yearly plan at ${money(withGst(r.yearlyAmountCents), "inr")} (${money(r.yearlyAmountCents, "inr")} + ${INDIA_GST}% GST)`
      : null,
  ].filter(Boolean);
  return (
    <div className="space-y-2">
      <p>This makes {parts.join(" and ")} in your Razorpay account, then saves them on India's price here.</p>
      <p>Nobody is charged. Razorpay can't change or delete a plan later, so check India's price is right first.</p>
    </div>
  );
}

/** One line over the cards when paid plans are shown on the website but can't be bought. */
function BuyableNote({ plans }: { plans: PlanView[] }) {
  const stuck = plans.filter((p) => p.planKey !== "FREE" && p.active && !p.onSale && !p.comingSoon);
  if (stuck.length === 0) return null;
  const names = stuck.map((p) => p.name || PLAN_LABEL[p.planKey] || p.planKey);
  return (
    <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 px-4 py-3 text-sm text-amber-900 dark:text-amber-200" data-buyable-note>
      <b>{names.join(", ")}</b> {stuck.length === 1 ? "is" : "are"} on the website but can&apos;t be bought yet. Each card says what&apos;s missing.
    </div>
  );
}

function PlanCard({
  p,
  onEdit,
  onSale,
  onDelete,
  onRazorpay,
}: {
  p: PlanView;
  onEdit: () => void;
  onSale: () => void;
  onDelete: () => void;
  onRazorpay: () => void;
}) {
  const [open, setOpen] = useState(false);
  const missing = razorpayPlansMissing(p);
  const free = p.planKey === "FREE";
  // Sold in India only: the main price is India's rupee price and no other country has one.
  const inRow = p.regionalPrices?.IN;
  const indiaOnly =
    !free &&
    (p.currency || "").toLowerCase() === "inr" &&
    Object.keys(p.regionalPrices || {}).every((code) => code === "IN");
  return (
    <div className="flex flex-col rounded-xl border bg-card p-4 shadow-[var(--shadow-card)]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold">{p.name || PLAN_LABEL[p.planKey]}</h2>
            {p.recommended && <Pill tone="info">Recommended</Pill>}
            {p.comingSoon && <Pill tone="warn">Coming soon</Pill>}
            {p.retired && <Pill tone="muted">Retired</Pill>}
            {p.added && <Pill tone="muted">Added</Pill>}
          </div>
          {p.subtitle && <p className="text-xs text-muted-foreground">{p.subtitle}</p>}
          {p.added && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              Works like {p.baseName || PLAN_LABEL[p.baseTier || ""] || p.baseTier} <span className="tech"> · <span className="font-mono">{p.planKey}</span></span>
            </p>
          )}
        </div>
        <span className="shrink-0 whitespace-nowrap">
          {p.onSale ? (
            <Pill tone="ok">On sale</Pill>
          ) : !p.exists ? (
            <Pill tone="muted">Not set up</Pill>
          ) : p.active && !free && !p.retired && !p.comingSoon ? (
            <Pill tone="warn">Can&apos;t be bought yet</Pill>
          ) : (
            <Pill tone="muted">Not on sale</Pill>
          )}
        </span>
      </div>

      <div className="mt-3 text-2xl font-semibold tabular-nums">
        {free ? "Free" : p.amountCents ? money(p.amountCents, p.currency) : "No price"}
        {!free && p.amountCents ? <span className="text-sm font-normal text-muted-foreground"> / month{indiaOnly ? " + GST" : ""}</span> : null}
      </div>
      {!free && p.yearlyAmountCents ? (
        <div className="text-xs tabular-nums text-muted-foreground" title={p.yearlyStripePriceId || (indiaOnly ? "" : "no yearly Stripe price")}>
          {money(p.yearlyAmountCents, p.currency)} / year{indiaOnly ? " + GST" : p.yearlyStripePriceId ? "" : " · no Stripe price yet"}
        </div>
      ) : null}
      {indiaOnly && <div className="text-xs text-muted-foreground">Sold in India only{inRow?.razorpayPlanId ? ", through Razorpay" : ""}</div>}
      {p.listPriceLabel && <div className="text-xs text-muted-foreground">Shown as {p.listPriceLabel}</div>}
      {!free && !indiaOnly && Object.keys(p.regionalPrices || {}).length > 0 && (
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
          {Object.entries(p.regionalPrices || {}).map(([code, r]) => (
            <span key={code} className="tabular-nums" title={[r.stripePriceId, r.razorpayPlanId, r.yearlyStripePriceId, r.yearlyRazorpayPlanId].filter(Boolean).join(" · ")}>
              {COUNTRIES.find((c) => c.code === code)?.label || code} {money(r.amountCents, r.currency)}
              {r.yearlyAmountCents ? ` (${money(r.yearlyAmountCents, r.currency)} / yr)` : ""}
              {code === "IN" ? " + GST" : ""}
              {r.razorpayPlanId ? " · Razorpay" : ""}
              {!r.stripePriceId && !r.razorpayPlanId ? " · not on sale yet" : ""}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1"><UsersIcon className="h-3.5 w-3.5" /> {num(p.subscribers)} on it now</span>
        {!free && (p.stripePriceId || !indiaOnly) && <span className="tech max-w-full truncate font-mono" title={p.stripePriceId || ""}>{p.stripePriceId || "no Stripe price"}</span>}
      </div>
      {!free && !p.retired && (missing.monthly || missing.yearly) ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-xs" data-razorpay-missing>
          <span className="text-amber-800 dark:text-amber-300">
            Needs its Razorpay {missing.monthly && missing.yearly ? "plans" : missing.monthly ? "monthly plan" : "yearly plan"} before India can pay
          </span>
          <Btn onClick={onRazorpay}>Make Razorpay plans</Btn>
        </div>
      ) : !free && p.active && !p.onSale && !p.comingSoon && !p.retired ? (
        <p className="mt-3 text-xs text-amber-700 dark:text-amber-400">
          Shown on the website, but nobody can buy it yet. Payments says why.
        </p>
      ) : null}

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
        {!p.retired && <Btn onClick={onEdit}><Pencil className="h-3.5 w-3.5" /> Edit</Btn>}
        {!free && (p.exists || p.active) && !(p.comingSoon && !p.active) && !(p.retired && !p.active) && (
          <Btn tone={p.active ? "danger" : "primary"} onClick={onSale}>{p.active ? "Take off sale" : "Put on sale"}</Btn>
        )}
        {(p.added || p.retired) && p.deletable && (
          <Btn tone="danger" onClick={onDelete}><Trash2 className="h-3.5 w-3.5" /> Remove</Btn>
        )}
      </div>
      {(p.added || p.retired) && !p.deletable && p.notDeletableBecause && (
        <p className="mt-2 text-xs text-muted-foreground">Can&apos;t be removed yet: {p.notDeletableBecause}</p>
      )}
      {p.comingSoon && !p.active && (
        <p className="mt-2 text-xs text-muted-foreground">Coming soon: you can name and price it, or give it to someone, but it can't go on sale until it opens.</p>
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
    yearlyPrice: plan.yearlyAmountCents ? (plan.yearlyAmountCents / 100).toFixed(2) : "",
    yearlyStripePriceId: plan.yearlyStripePriceId || "",
    recommended: plan.recommended,
  });
  type CountryForm = {
    price: string;
    currency: string;
    stripePriceId: string;
    razorpayPlanId: string;
    yearlyPrice: string;
    yearlyStripePriceId: string;
    yearlyRazorpayPlanId: string;
  };
  const [regional, setRegional] = useState<Record<string, CountryForm>>(() =>
    Object.fromEntries(
      COUNTRIES.map((c) => {
        const r = plan.regionalPrices?.[c.code];
        return [c.code, {
          price: r?.amountCents != null ? (r.amountCents / 100).toFixed(2) : "",
          currency: (r?.currency || c.currency).toLowerCase(),
          stripePriceId: r?.stripePriceId || "",
          razorpayPlanId: r?.razorpayPlanId || "",
          yearlyPrice: r?.yearlyAmountCents ? (r.yearlyAmountCents / 100).toFixed(2) : "",
          yearlyStripePriceId: r?.yearlyStripePriceId || "",
          yearlyRazorpayPlanId: r?.yearlyRazorpayPlanId || "",
        }];
      }),
    ),
  );
  const setCountry = (code: string, k: keyof CountryForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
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
    const yearCents = f.yearlyPrice.trim() === "" ? 0 : Math.round(Number(f.yearlyPrice) * 100);
    if (!isFinite(yearCents) || yearCents < 0) {
      setErr(`The yearly price should be a number, like ${SUGGESTED_YEARLY[plan.planKey]?.US || "490"}.`);
      return;
    }
    if (yearCents === 0 && f.yearlyStripePriceId.trim() !== "") {
      setErr("A yearly Stripe price needs the yearly amount it charges.");
      return;
    }
    const countryPrices: Record<string, RegionalPrice> = {};
    for (const c of COUNTRIES) {
      const r = regional[c.code];
      const filled = [r.price, r.stripePriceId, r.razorpayPlanId, r.yearlyPrice, r.yearlyStripePriceId, r.yearlyRazorpayPlanId];
      if (filled.every((v) => v.trim() === "")) continue; // no price for this country
      const rc = Math.round(Number(r.price) * 100);
      if (r.price.trim() === "" || !isFinite(rc) || rc <= 0) {
        setErr(`The price for ${c.label} should be a number above zero, like ${SUGGESTED[plan.planKey]?.[c.code] || "1999"}.`);
        return;
      }
      const ry = r.yearlyPrice.trim() === "" ? null : Math.round(Number(r.yearlyPrice) * 100);
      if (ry !== null && (!isFinite(ry) || ry <= 0)) {
        setErr(`The yearly price for ${c.label} should be a number above zero, like ${SUGGESTED_YEARLY[plan.planKey]?.[c.code] || "14990"}.`);
        return;
      }
      if (ry === null && (r.yearlyStripePriceId.trim() || r.yearlyRazorpayPlanId.trim())) {
        setErr(`A yearly price id for ${c.label} needs the yearly amount it charges.`);
        return;
      }
      countryPrices[c.code] = {
        amountCents: rc,
        currency: r.currency.trim().toLowerCase(),
        stripePriceId: r.stripePriceId.trim() || null,
        razorpayPlanId: r.razorpayPlanId.trim() || null,
        yearlyAmountCents: ry,
        yearlyStripePriceId: r.yearlyStripePriceId.trim() || null,
        yearlyRazorpayPlanId: r.yearlyRazorpayPlanId.trim() || null,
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
        yearlyAmountCents: free ? null : yearCents,
        yearlyStripePriceId: free ? null : f.yearlyStripePriceId.trim(),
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
            <Field
              label="Price per year (optional)"
              hint={`Billed yearly, in the same currency. Empty: not sold yearly.${SUGGESTED_YEARLY[plan.planKey] ? ` Suggested ${SUGGESTED_YEARLY[plan.planKey].US} USD (2 months free).` : ""}`}
            >
              <input className={inputCls} inputMode="decimal" value={f.yearlyPrice} onChange={set("yearlyPrice")} placeholder={SUGGESTED_YEARLY[plan.planKey]?.US || ""} aria-label="Price per year" />
            </Field>
            <Field label="Stripe yearly price id" hint="Its own price in Stripe: yearly, matching the price per year.">
              <input className={`${inputCls} font-mono`} value={f.yearlyStripePriceId} onChange={set("yearlyStripePriceId")} placeholder="price_…" aria-label="Stripe yearly price id" />
            </Field>
          </>
        )}
        {!free && (
          <fieldset className="min-w-0 space-y-3 rounded-lg border p-3 sm:col-span-2">
            <legend className="px-1 text-xs font-medium text-muted-foreground">Prices by country (optional)</legend>
            <Explain title="How country prices work">
              People who signed up in these countries see and pay this price. Everyone else, and anyone already paying in
              another currency, pays the main price. Each needs its own monthly Stripe price in that currency - or, for
              India, a Razorpay plan (UPI AutoPay, cards, netbanking), which is used first when the server has
              Razorpay keys. Leave a country empty to use the main price there.
            </Explain>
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
                    <Field label="Razorpay plan id" hint={`From Razorpay, Subscriptions, Plans: monthly, INR, at the price + ${INDIA_GST}% GST${regional.IN?.price ? ` (₹${(withGst(Math.round(parseFloat(regional.IN.price) * 100) || 0) / 100).toFixed(2)})` : ""}.`}>
                      <input className={`${inputCls} font-mono`} value={regional[c.code].razorpayPlanId} onChange={setCountry(c.code, "razorpayPlanId")} placeholder="plan_…" aria-label={`Razorpay plan for ${c.label}`} />
                    </Field>
                  )}
                </div>
                <div className="hidden sm:block" />
                <Field label="Price per year" hint={SUGGESTED_YEARLY[plan.planKey] ? `Suggested ${SUGGESTED_YEARLY[plan.planKey][c.code]} ${c.currency.toUpperCase()} (2 months free). Empty: not sold yearly here.` : "Empty: not sold yearly here."}>
                  <input className={inputCls} inputMode="decimal" value={regional[c.code].yearlyPrice} onChange={setCountry(c.code, "yearlyPrice")} placeholder={SUGGESTED_YEARLY[plan.planKey]?.[c.code] || ""} aria-label={`Yearly price for ${c.label}`} />
                </Field>
                <div className="min-w-0 space-y-2">
                  <Field label="Stripe yearly price id" hint={c.code === "IN" ? "Optional when a yearly Razorpay plan is set." : "Yearly, in that currency."}>
                    <input className={`${inputCls} font-mono`} value={regional[c.code].yearlyStripePriceId} onChange={setCountry(c.code, "yearlyStripePriceId")} placeholder="price_…" aria-label={`Stripe yearly price for ${c.label}`} />
                  </Field>
                  {c.code === "IN" && (
                    <Field label="Razorpay yearly plan id" hint={`Razorpay, Subscriptions, Plans: yearly, INR, the year's price + ${INDIA_GST}% GST${regional.IN?.yearlyPrice ? ` (₹${(withGst(Math.round(parseFloat(regional.IN.yearlyPrice) * 100) || 0) / 100).toFixed(2)})` : ""}.`}>
                      <input className={`${inputCls} font-mono`} value={regional[c.code].yearlyRazorpayPlanId} onChange={setCountry(c.code, "yearlyRazorpayPlanId")} placeholder="plan_…" aria-label={`Razorpay yearly plan for ${c.label}`} />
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
      {hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}
