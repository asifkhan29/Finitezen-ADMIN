import { Explain } from "@/components/admin/guide";
import { useState } from "react";
import { Check, Pencil, Plus, Trash2, TriangleAlert, Users as UsersIcon } from "lucide-react";
import { Pill, Section } from "@/components/admin/primitives";
import {
  adminApi,
  GRANTABLE,
  newPlanKeyProblem,
  PLAN_LABEL,
  planKeyFromName,
  PlanView,
  RegionalPrice,
} from "@/components/admin/api/adminApi";
import { Btn, Confirm, Dialog, Empty, ErrorBox, inputCls, Loading, money, num, Select, useLoad, useToast } from "@/components/admin/kit";
import { Page } from "@/components/admin/page";
import { PAGES } from "@/components/admin/pages";
import { Choices } from "@/components/admin/strip";
import { Features } from "./Features";
import { PlanLimits, type TypedLimits } from "./PlanLimits";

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
  { code: "US", label: "United States", currency: "usd" },
  { code: "IN", label: "India", currency: "inr" },
  { code: "SA", label: "Saudi Arabia", currency: "sar" },
];
const SUGGESTED: Record<string, Record<string, string>> = {
  // India: the pricing sheet's ₹1,499 / ₹3,499 / ₹6,999 (back on
  // 19 December 2026). US and Saudi: the January 2027 sheets (UsaAndKsaPrices202701).
  // A plan on sale at an old amount keeps it until its new Stripe price /
  // Razorpay plan is saved here.
  FREELANCER_PRO: { US: "49", IN: "1499", SA: "189" }, // Starter
  FREELANCER_ELITE: { US: "99", IN: "3499", SA: "399" }, // Growth
  AGENCY_PRO: { US: "199", IN: "6999", SA: "799" }, // Agency
};
/** Billed yearly: ten months' price for twelve. */
const SUGGESTED_YEARLY: Record<string, Record<string, string>> = Object.fromEntries(
  Object.entries(SUGGESTED).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([c, p]) => [c, String(Number(p) * 10)]))]),
);
/** What a country's price comes with, when it isn't the plan's own limits. */
const COUNTRY_NOTE: Record<string, Record<string, string>> = {};

/**
 * The plans: what they cost, whether they're on sale, and what they include. One plan shows at a time.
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
  // Kept here, so numbers typed under Limits are still there after a look at another part.
  const [typed, setTyped] = useState<TypedLimits>({});
  return (
    <Page
      page={PAGES.plans}
      show={{
        sale: <PlansOnSale />,
        limits: <PlanLimits typed={typed} setTyped={setTyped} />,
        features: <Features />,
      }}
    />
  );
}

const nameOf = (p: PlanView) => p.name || PLAN_LABEL[p.planKey] || p.planKey;

/** On the website, but nobody can buy it yet. */
const isStuck = (p: PlanView) => p.planKey !== "FREE" && p.active && !p.onSale && !p.comingSoon && !p.retired;

function PlansOnSale() {
  const { data, error, loading, reload, setData } = useLoad(() => adminApi.plans(), []);
  const [picked, setPicked] = useState("");
  const [editing, setEditing] = useState<PlanView | null>(null);
  const [saleFor, setSaleFor] = useState<PlanView | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleteFor, setDeleteFor] = useState<PlanView | null>(null);
  const [razorpayFor, setRazorpayFor] = useState<PlanView | null>(null);
  const [abroadFor, setAbroadFor] = useState<PlanView | null>(null);
  const [stripeFor, setStripeFor] = useState<PlanView | null>(null);
  const toast = useToast();

  const replace = (p: PlanView) => setData((all) => (all || []).map((x) => (x.planKey === p.planKey ? p : x)));
  const all = data || [];
  const sold = all.filter((p) => !p.retired);
  const retired = all.filter((p) => p.retired);
  const plan = all.find((p) => p.planKey === picked) ?? sold[0] ?? retired[0];

  return (
    <>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data ? (
        <Loading label="Loading plans…" />
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex min-w-0 max-w-full flex-col gap-3" data-plans>
              {plan && (
                <Choices
                  label="Plan"
                  value={plan.planKey}
                  onChange={setPicked}
                  options={[
                    ...sold.map((p) => ({ value: p.planKey as string, label: nameOf(p), alert: isStuck(p) })),
                    ...retired.map((p) => ({ value: p.planKey as string, label: nameOf(p), n: "no longer sold" })),
                  ]}
                />
              )}
            </div>
            <Btn onClick={() => setAdding(true)}>
              <Plus className="h-4 w-4" aria-hidden /> Add a plan
            </Btn>
          </div>
          <BuyableNote plans={sold} onPick={setPicked} />
          {plan ? (
            <PlanSheet
              key={plan.planKey}
              p={plan}
              onEdit={() => setEditing(plan)}
              onSale={() => setSaleFor(plan)}
              onDelete={() => setDeleteFor(plan)}
              onRazorpay={() => setRazorpayFor(plan)}
              onRazorpayAbroad={() => setAbroadFor(plan)}
              onStripe={() => setStripeFor(plan)}
            />
          ) : (
            !error && <div className="px-card"><Empty>No plans yet. Add one to start.</Empty></div>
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
      {abroadFor && (
        <Confirm
          title={`Make US and Saudi Razorpay plans for ${abroadFor.name || PLAN_LABEL[abroadFor.planKey]}?`}
          body={<AbroadPlansBody p={abroadFor} />}
          confirmLabel="Make plans"
          onConfirm={() =>
            adminApi.makeRazorpayPlansAbroad(abroadFor.planKey).then((p) => {
              replace(p);
              toast.show(`${p.name || PLAN_LABEL[p.planKey]} has its dollar and riyal plans in Razorpay.`);
            })
          }
          onClose={() => {
            // A failed one still saved those before it: show what is saved now.
            reload();
            setAbroadFor(null);
          }}
        />
      )}
      {stripeFor && (
        <Confirm
          title={`Make Stripe prices for ${stripeFor.name || PLAN_LABEL[stripeFor.planKey]}?`}
          body={<StripePricesBody p={stripeFor} />}
          confirmLabel="Make prices"
          onConfirm={() =>
            adminApi.makeStripePrices(stripeFor.planKey).then((p) => {
              replace(p);
              toast.show(`${p.name || PLAN_LABEL[p.planKey]} has its Stripe prices.`);
            })
          }
          onClose={() => {
            // A failed one still saved those before it: show what is saved now.
            reload();
            setStripeFor(null);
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
            setPicked(p.planKey);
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
    </>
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
            <span className="text-[13px] font-medium text-foreground/85">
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
            <Trash2 className="h-4 w-4" aria-hidden /> {people > 0 ? "Move them and remove" : "Remove plan"}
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
          A new plan works like one of the plans below: it has that plan&apos;s limits. It gets its own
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
        <div className="min-w-0 sm:col-span-2">
          <Choices wrap label="Works like" value={base} onChange={setBase} options={BASES} />
          <span className="mt-1 block text-xs text-muted-foreground">
            The same mailboxes, sign-ins, autopilot and credits as that plan.
          </span>
        </div>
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
  // One saved here that the server's keys don't know, or that charges another amount, is as good as none.
  const gone = p.razorpayPlansGone || [];
  return {
    monthly: !r.razorpayPlanId || gone.includes("monthly"),
    yearly: !!r.yearlyAmountCents && (!r.yearlyRazorpayPlanId || gone.includes("yearly")),
  };
}

function RazorpayPlansBody({ p }: { p: PlanView }) {
  const r = p.regionalPrices?.IN;
  const need = razorpayPlansMissing(p);
  const parts = [
    need.monthly && r?.amountCents ? `a monthly plan at ${money(r.amountCents, "inr")}` : null,
    need.yearly && r?.yearlyAmountCents ? `a yearly plan at ${money(r.yearlyAmountCents, "inr")}` : null,
  ].filter(Boolean);
  return (
    <div className="space-y-2">
      <p>This makes {parts.join(" and ")} in your Razorpay account, then saves them on India's price here.</p>
      <p>Nobody is charged. Razorpay can't change or delete a plan later, so check India's price is right first.</p>
    </div>
  );
}

/** US and Saudi prices that still need a Razorpay plan, charged exactly as shown. */
function abroadPlansMissing(p: PlanView): { where: string; amountCents: number; currency: string; per: "month" | "year" }[] {
  if (p.planKey === "FREE") return [];
  const gone = p.razorpayPlansGone || [];
  return (["US", "SA"] as const).flatMap((code) => {
    const r = p.regionalPrices?.[code];
    if (!r || !r.amountCents) return [];
    const where = COUNTRIES.find((c) => c.code === code)?.label || code;
    const currency = r.currency || "usd";
    return [
      ...(r.razorpayPlanId && !gone.includes(`${code} monthly`) ? [] : [{ where, amountCents: r.amountCents, currency, per: "month" as const }]),
      ...(r.yearlyAmountCents && (!r.yearlyRazorpayPlanId || gone.includes(`${code} yearly`))
        ? [{ where, amountCents: r.yearlyAmountCents, currency, per: "year" as const }]
        : []),
    ];
  });
}

function AbroadPlansBody({ p }: { p: PlanView }) {
  return (
    <div className="space-y-2">
      <p>This makes these plans in your Razorpay account and saves them here:</p>
      <ul className="list-disc space-y-1 pl-5">
        {abroadPlansMissing(p).map((m) => (
          <li key={m.where + m.per}>
            {m.where}: {money(m.amountCents, m.currency)} a {m.per}
          </li>
        ))}
      </ul>
      <p>
        Nobody is charged. Razorpay refuses them until it has approved international payments for your account. It
        can&apos;t change or delete a plan later, so check the prices first.
      </p>
    </div>
  );
}

/** The countries Stripe can charge, and the prices there that have no Stripe price yet. */
function stripePricesMissing(p: PlanView): { where: string; amountCents: number; currency: string; per: "month" | "year" }[] {
  if (p.planKey === "FREE") return [];
  return (["US", "SA"] as const).flatMap((code) => {
    const r = p.regionalPrices?.[code];
    if (!r || !r.amountCents) return [];
    const where = COUNTRIES.find((c) => c.code === code)?.label || code;
    const currency = r.currency || "usd";
    return [
      ...(r.stripePriceId ? [] : [{ where, amountCents: r.amountCents, currency, per: "month" as const }]),
      ...(r.yearlyAmountCents && !r.yearlyStripePriceId ? [{ where, amountCents: r.yearlyAmountCents, currency, per: "year" as const }] : []),
    ];
  });
}

function StripePricesBody({ p }: { p: PlanView }) {
  if (stripePricesMissing(p).length === 0) {
    return <p>This checks the prices saved here against Stripe, and makes new ones for any that don&apos;t work with the keys on the server. Nobody is charged.</p>;
  }
  return (
    <div className="space-y-2">
      <p>This makes these prices in your Stripe account and saves them here:</p>
      <ul className="list-disc space-y-1 pl-5">
        {stripePricesMissing(p).map((m) => (
          <li key={m.where + m.per}>
            {m.where}: {money(m.amountCents, m.currency)} a {m.per}
          </li>
        ))}
      </ul>
      <p>Nobody is charged. With Stripe&apos;s test keys on the server only test users can buy; after the live keys go in, press this again.</p>
    </div>
  );
}

/** A line on top when paid plans are shown on the website but can't be bought. */
function BuyableNote({ plans, onPick }: { plans: PlanView[]; onPick: (key: string) => void }) {
  const stuck = plans.filter(isStuck);
  if (stuck.length === 0) return null;
  return (
    <div className="flex items-start gap-2.5 px-note px-4 py-3 text-sm" data-buyable-note>
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <p className="min-w-0">
        {stuck.map((p, i) => (
          <span key={p.planKey}>
            {i > 0 && (i === stuck.length - 1 ? " and " : ", ")}
            <button type="button" onClick={() => onPick(p.planKey)} className="font-semibold underline underline-offset-2">{nameOf(p)}</button>
          </span>
        ))}{" "}
        {stuck.length === 1 ? "is" : "are"} on the website but can&apos;t be bought yet. Pick the plan to see what&apos;s missing.
      </p>
    </div>
  );
}

/** One plan: its price and what can be done with it on the left, what it includes on the right. */
function PlanSheet({
  p,
  onEdit,
  onSale,
  onDelete,
  onRazorpay,
  onRazorpayAbroad,
  onStripe,
}: {
  p: PlanView;
  onEdit: () => void;
  onSale: () => void;
  onDelete: () => void;
  onRazorpay: () => void;
  onRazorpayAbroad: () => void;
  onStripe: () => void;
}) {
  const missing = razorpayPlansMissing(p);
  const free = p.planKey === "FREE";
  // Sold in India only: the main price is India's rupee price and no other country has one.
  const inRow = p.regionalPrices?.IN;
  const countries = Object.entries(p.regionalPrices || {});
  const indiaOnly = !free && (p.currency || "").toLowerCase() === "inr" && countries.every(([code]) => code === "IN");
  // The price on top: the United States' own, else the main one.
  const top = p.regionalPrices?.US?.amountCents ? p.regionalPrices.US : p;
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]" data-plan={p.planKey}>
      <section className="px-card p-4 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold tracking-[-0.02em]">{nameOf(p)}</h2>
          {p.onSale ? (
            <Pill tone="ok">On sale</Pill>
          ) : !p.exists ? (
            <Pill tone="muted">Not set up</Pill>
          ) : p.active && !free && !p.retired && !p.comingSoon ? (
            <Pill tone="warn">Can&apos;t be bought yet</Pill>
          ) : (
            <Pill tone="muted">Not on sale</Pill>
          )}
          {p.recommended && <Pill tone="info">Recommended</Pill>}
          {p.comingSoon && <Pill tone="warn">Coming soon</Pill>}
          {p.retired && <Pill tone="muted">Retired</Pill>}
          {p.added && <Pill tone="muted">Added by an admin</Pill>}
        </div>
        {p.subtitle && <p className="mt-1 text-sm text-muted-foreground">{p.subtitle}</p>}
        {p.added && (
          <p className="mt-0.5 text-sm text-muted-foreground">Works like {p.baseName || PLAN_LABEL[p.baseTier || ""] || p.baseTier}.</p>
        )}

        <p className="mt-4 text-4xl font-semibold tracking-[-0.04em] tabular-nums">
          {free ? "Free" : top.amountCents ? money(top.amountCents, top.currency) : "No price"}
          {!free && top.amountCents ? <span className="text-base font-normal tracking-normal text-muted-foreground"> a month</span> : null}
        </p>
        {!free && top.yearlyAmountCents ? (
          <p className="mt-1 text-sm tabular-nums text-muted-foreground">
            or {money(top.yearlyAmountCents, top.currency)} a year
          </p>
        ) : null}
        {indiaOnly && <p className="mt-1 text-sm text-muted-foreground">Sold in India only{inRow?.razorpayPlanId ? ", through Razorpay" : ""}.</p>}
        {p.listPriceLabel && <p className="mt-1 text-sm text-muted-foreground">The website shows it as {p.listPriceLabel}.</p>}

        {!free && !indiaOnly && countries.length > 0 && (
          <ul className="mt-4 space-y-2">
            {countries.map(([code, r]) => (
              <li key={code} className="px-tile flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-2.5 text-sm">
                <span className="font-medium">{COUNTRIES.find((c) => c.code === code)?.label || code}</span>
                <span className="tabular-nums">
                  {money(r.amountCents, r.currency)} a month{r.yearlyAmountCents ? `, ${money(r.yearlyAmountCents, r.currency)} a year` : ""}
                </span>
                {!r.stripePriceId && !r.razorpayPlanId && <span className="w-full text-xs text-muted-foreground">Not on sale there yet.</span>}
                {r.razorpayPlanId && <span className="w-full text-xs text-muted-foreground">Paid through Razorpay.</span>}
              </li>
            ))}
          </ul>
        )}

        <p className="mt-4 flex items-center gap-1.5 text-sm">
          <UsersIcon className="h-4 w-4 text-primary" aria-hidden /> <b className="font-semibold">{num(p.subscribers)}</b> {p.subscribers === 1 ? "person is" : "people are"} on it now
        </p>
        <p className="tech mt-1 break-all font-mono text-xs text-muted-foreground">
          {[p.planKey, !free && (p.stripePriceId || (!indiaOnly && "no Stripe price")), p.yearlyStripePriceId, ...countries.flatMap(([, r]) => [r.stripePriceId, r.razorpayPlanId, r.yearlyStripePriceId, r.yearlyRazorpayPlanId])].filter(Boolean).join(" · ")}
        </p>

        {!free && !p.retired && (missing.monthly || missing.yearly) ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-note px-4 py-3 text-sm" data-razorpay-missing>
            <span className="min-w-0 flex-1 basis-48">
              India can&apos;t pay yet: it needs its Razorpay {missing.monthly && missing.yearly ? "plans" : missing.monthly ? "monthly plan" : "yearly plan"}.
              {!!p.razorpayPlansGone?.some((g) => g === "monthly" || g === "yearly") && " The one saved here was made in test mode, or charges another amount than this price."}
            </span>
            <Btn onClick={onRazorpay}>Make Razorpay plans</Btn>
          </div>
        ) : isStuck(p) && abroadPlansMissing(p).length === 0 ? (
          <p className="mt-4 px-note px-4 py-3 text-sm">
            It&apos;s on the website, but nobody can buy it yet. Who can pay, under Money, says why.
          </p>
        ) : null}

        {!!p.payingOldGst && (
          <p className="mt-3 px-note px-4 py-3 text-sm" data-old-gst>
            {p.payingOldGst === 1 ? "1 person is" : `${num(p.payingOldGst)} people are`} still charged the old amount with GST. Razorpay
            goes on charging it until they cancel, so ask them to cancel and buy again. Money, Payments lists who paid it and exactly
            how much to give back; their plan stays as it is.
          </p>
        )}

        {!p.retired && abroadPlansMissing(p).length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-note px-4 py-3 text-sm" data-razorpay-abroad-missing>
            <span className="min-w-0 flex-1 basis-48">
              {[...new Set(abroadPlansMissing(p).map((m) => m.where))].join(" and ")} can&apos;t pay yet: the dollar and riyal plans
              aren&apos;t made in Razorpay.
            </span>
            <Btn onClick={onRazorpayAbroad}>Make US and Saudi plans</Btn>
          </div>
        )}

        {!free && !p.retired && (p.regionalPrices?.US?.amountCents || p.regionalPrices?.SA?.amountCents) ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1 text-sm text-muted-foreground" data-stripe-prices>
            <span className="min-w-0 flex-1 basis-48">
              {stripePricesMissing(p).length > 0
                ? "Stripe can take US and Saudi payments instead of Razorpay. Its prices aren't made, and aren't needed now."
                : "US and Saudi Arabia have Stripe prices too, used only where Razorpay doesn't take the payment. Make them again after changing Stripe's keys."}
            </span>
            <Btn onClick={onStripe}>Make Stripe prices</Btn>
          </div>
        ) : null}

        <div className="mt-5 flex flex-wrap gap-2">
          {!p.retired && <Btn tone="primary" onClick={onEdit}><Pencil className="h-4 w-4" aria-hidden /> Edit name and prices</Btn>}
          {!free && (p.exists || p.active) && !(p.comingSoon && !p.active) && !(p.retired && !p.active) && (
            <Btn tone={p.active ? "danger" : undefined} onClick={onSale}>{p.active ? "Take off sale" : "Put on sale"}</Btn>
          )}
          {(p.added || p.retired) && p.deletable && (
            <Btn tone="danger" onClick={onDelete}><Trash2 className="h-4 w-4" aria-hidden /> Remove</Btn>
          )}
        </div>
        {(p.added || p.retired) && !p.deletable && p.notDeletableBecause && (
          <p className="mt-3 text-sm text-muted-foreground">Can&apos;t be removed yet: {p.notDeletableBecause}</p>
        )}
        {p.comingSoon && !p.active && (
          <p className="mt-3 text-sm text-muted-foreground">Coming soon: you can name and price it, or give it to someone, but it can&apos;t go on sale until it opens.</p>
        )}
        {p.retired && <p className="mt-3 text-sm text-muted-foreground">Nobody can buy it any more. It stays here while someone is still on it.</p>}
      </section>

      <Section title="What it includes">
        {p.limits.length === 0 ? (
          <Empty>Nothing listed for this plan.</Empty>
        ) : (
          <div className="space-y-5 p-4 text-sm sm:p-5">
            {p.limits.map((g) => (
              <div key={g.title}>
                <h3 className="font-semibold">{g.title}</h3>
                <ul className="mt-2 space-y-1.5 text-muted-foreground">
                  {g.items.map((i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /> <span className="min-w-0">{i}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Section>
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
  // One part of the form at a time; everything typed is kept, and Save saves all of it.
  const [part, setPart] = useState("words");
  const stop = (where: string, message: string) => {
    setPart(where);
    setErr(message);
  };
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((v) => ({ ...v, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cents = f.price.trim() === "" ? null : Math.round(Number(f.price) * 100);
    if (cents !== null && (!isFinite(cents) || cents < 0)) {
      stop("main", "The price should be a number, like 19 or 19.99.");
      return;
    }
    const yearCents = f.yearlyPrice.trim() === "" ? 0 : Math.round(Number(f.yearlyPrice) * 100);
    if (!isFinite(yearCents) || yearCents < 0) {
      stop("main", `The yearly price should be a number, like ${SUGGESTED_YEARLY[plan.planKey]?.US || "490"}.`);
      return;
    }
    if (yearCents === 0 && f.yearlyStripePriceId.trim() !== "") {
      stop("main", "A yearly Stripe price needs the yearly amount it charges.");
      return;
    }
    const countryPrices: Record<string, RegionalPrice> = {};
    for (const c of COUNTRIES) {
      const r = regional[c.code];
      const filled = [r.price, r.stripePriceId, r.razorpayPlanId, r.yearlyPrice, r.yearlyStripePriceId, r.yearlyRazorpayPlanId];
      if (filled.every((v) => v.trim() === "")) continue; // no price for this country
      const rc = Math.round(Number(r.price) * 100);
      if (r.price.trim() === "" || !isFinite(rc) || rc <= 0) {
        stop(c.code, `The price for ${c.label} should be a number above zero, like ${SUGGESTED[plan.planKey]?.[c.code] || "1999"}.`);
        return;
      }
      const ry = r.yearlyPrice.trim() === "" ? null : Math.round(Number(r.yearlyPrice) * 100);
      if (ry !== null && (!isFinite(ry) || ry <= 0)) {
        stop(c.code, `The yearly price for ${c.label} should be a number above zero, like ${SUGGESTED_YEARLY[plan.planKey]?.[c.code] || "14990"}.`);
        return;
      }
      if (ry === null && (r.yearlyStripePriceId.trim() || r.yearlyRazorpayPlanId.trim())) {
        stop(c.code, `A yearly price id for ${c.label} needs the yearly amount it charges.`);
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
    <Dialog title={`Edit ${nameOf(plan)}`} onClose={busy ? () => {} : onClose} wide>
      <form onSubmit={submit} className="space-y-4 text-sm">
        {!free && (
          <Choices
            hideLabel
            label="Part of the plan"
            value={part}
            onChange={setPart}
            options={[
              { value: "words", label: "Name and text" },
              // With a US price of its own nobody is charged the main price, so it isn't asked.
              ...(plan.regionalPrices?.US?.amountCents ? [] : [{ value: "main", label: "Main price" }]),
              ...COUNTRIES.map((c) => ({ value: c.code, label: `Price in ${c.label}` })),
            ]}
          />
        )}

        {(free || part === "words") && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Name"><input className={inputCls} value={f.name} onChange={set("name")} maxLength={60} /></Field>
            <Field label="Short line under the name"><input className={inputCls} value={f.subtitle} onChange={set("subtitle")} maxLength={120} placeholder="e.g. Solo recruiter" /></Field>
            <div className="sm:col-span-2">
              <Field label="Description"><textarea className={`${inputCls} min-h-20`} value={f.description} onChange={set("description")} maxLength={500} /></Field>
            </div>
            <Field label="Price shown instead (optional)" hint="Only for the main price. Leave empty to show the price.">
              <input className={inputCls} value={f.listPriceLabel} onChange={set("listPriceLabel")} maxLength={30} />
            </Field>
            <label className="flex items-center gap-2.5 sm:mt-7 sm:self-start">
              <input type="checkbox" className="h-4 w-4" checked={f.recommended} onChange={set("recommended")} /> Mark as recommended
            </label>
          </div>
        )}

        {!free && part === "main" && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label="Price per month"
              hint={`What Stripe charges, e.g. 19 or 19.99.${SUGGESTED[plan.planKey] ? ` Suggested ${SUGGESTED[plan.planKey].US} USD.` : ""}`}
            >
              <div className="flex gap-2">
                <input className={inputCls} inputMode="decimal" value={f.price} onChange={set("price")} placeholder="19" />
                <input className={`${inputCls} !w-20 uppercase`} value={f.currency} onChange={set("currency")} maxLength={3} aria-label="Currency" />
              </div>
            </Field>
            <Field label="Stripe price id" hint="Starts with price_. Must be monthly and match the price.">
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
          </div>
        )}

        {!free &&
          COUNTRIES.filter((c) => c.code === part).map((c) => (
            <div key={c.code} className="space-y-4">
              <Explain title="How country prices work">
                Accounts that hire in {c.label} see and pay this price, in {c.currency.toUpperCase()}. It needs a Razorpay plan
                that charges exactly this amount, with no tax added. Save the price, then
                press the button on the plan to make it.
              </Explain>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Price per month" hint={SUGGESTED[plan.planKey] ? `Suggested ${SUGGESTED[plan.planKey][c.code]} ${c.currency.toUpperCase()}.${COUNTRY_NOTE[plan.planKey]?.[c.code] ? ` ${COUNTRY_NOTE[plan.planKey][c.code]}` : ""}` : undefined}>
                  <div className="flex gap-2">
                    <input className={inputCls} inputMode="decimal" value={regional[c.code].price} onChange={setCountry(c.code, "price")} placeholder={SUGGESTED[plan.planKey]?.[c.code] || ""} aria-label={`Price for ${c.label}`} />
                    <input className={`${inputCls} !w-20 uppercase`} value={regional[c.code].currency} onChange={setCountry(c.code, "currency")} maxLength={3} aria-label={`Currency for ${c.label}`} />
                  </div>
                </Field>
                <Field label="Price per year" hint={SUGGESTED_YEARLY[plan.planKey] ? `Suggested ${SUGGESTED_YEARLY[plan.planKey][c.code]} ${c.currency.toUpperCase()} (2 months free). Empty: not sold yearly here.` : "Empty: not sold yearly here."}>
                  <input className={inputCls} inputMode="decimal" value={regional[c.code].yearlyPrice} onChange={setCountry(c.code, "yearlyPrice")} placeholder={SUGGESTED_YEARLY[plan.planKey]?.[c.code] || ""} aria-label={`Yearly price for ${c.label}`} />
                </Field>
                {c.code === "IN" && (
                  <>
                    <Field label="Razorpay plan id" hint="From Razorpay, Subscriptions, Plans: monthly, INR, at exactly this price.">
                      <input className={`${inputCls} font-mono`} value={regional[c.code].razorpayPlanId} onChange={setCountry(c.code, "razorpayPlanId")} placeholder="plan_…" aria-label={`Razorpay plan for ${c.label}`} />
                    </Field>
                    <Field label="Razorpay yearly plan id" hint="Razorpay, Subscriptions, Plans: yearly, INR, at exactly the year's price.">
                      <input className={`${inputCls} font-mono`} value={regional[c.code].yearlyRazorpayPlanId} onChange={setCountry(c.code, "yearlyRazorpayPlanId")} placeholder="plan_…" aria-label={`Razorpay yearly plan for ${c.label}`} />
                    </Field>
                  </>
                )}
                {c.code !== "IN" && (
                  <>
                    <Field label="Razorpay plan id" hint={`From Razorpay, Subscriptions, Plans: monthly, ${c.currency.toUpperCase()}, at exactly this price.`}>
                      <input className={`${inputCls} font-mono`} value={regional[c.code].razorpayPlanId} onChange={setCountry(c.code, "razorpayPlanId")} placeholder="plan_…" aria-label={`Razorpay plan for ${c.label}`} />
                    </Field>
                    <Field label="Razorpay yearly plan id" hint={`Razorpay, Subscriptions, Plans: yearly, ${c.currency.toUpperCase()}, at exactly the year's price.`}>
                      <input className={`${inputCls} font-mono`} value={regional[c.code].yearlyRazorpayPlanId} onChange={setCountry(c.code, "yearlyRazorpayPlanId")} placeholder="plan_…" aria-label={`Razorpay yearly plan for ${c.label}`} />
                    </Field>
                  </>
                )}
                <Field label="Stripe price id" hint="Optional when a Razorpay plan is set.">
                  <input className={`${inputCls} font-mono`} value={regional[c.code].stripePriceId} onChange={setCountry(c.code, "stripePriceId")} placeholder="price_…" aria-label={`Stripe price for ${c.label}`} />
                </Field>
                <Field label="Stripe yearly price id" hint="Optional when a yearly Razorpay plan is set.">
                  <input className={`${inputCls} font-mono`} value={regional[c.code].yearlyStripePriceId} onChange={setCountry(c.code, "yearlyStripePriceId")} placeholder="price_…" aria-label={`Stripe yearly price for ${c.label}`} />
                </Field>
              </div>
            </div>
          ))}

        {!free && (
          <label className="flex items-start gap-2.5 text-xs text-muted-foreground">
            <input type="checkbox" className="mt-0.5" checked={skip} onChange={(e) => setSkip(e.target.checked)} />
            Save without checking the price with Stripe and Razorpay (only if they're down)
          </label>
        )}
        {err && <ErrorBox message={err} />}
        <div className="flex flex-wrap justify-end gap-2">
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
      <span className="text-[13px] font-medium text-foreground/85">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}
