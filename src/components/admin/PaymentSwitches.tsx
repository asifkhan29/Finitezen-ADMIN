import { useState, type ReactNode } from "react";
import { Pill, Section } from "./primitives";
import { adminApi, type PaymentSettingsView } from "./api/adminApi";
import { Confirm, ErrorBox, fmtDate, fromNow, Loading, money, useLoad, useToast } from "./kit";
import { Switch } from "@/components/ui/switch";

/* TAKING PAYMENTS: two switches. Razorpay charges India's prices, Stripe the
   rest. Off = no new purchases through it and no buy buttons for the plans it
   would charge. People already paying keep their plan; renewals, cancelling
   and refunds carry on either way. Test users can buy with them off, to try
   paying before it opens to everyone. */

type Service = "razorpay" | "stripe";

const SERVICE = {
  razorpay: { name: "Razorpay", covers: "India's prices" },
  stripe: { name: "Stripe", covers: "US and Saudi Arabia prices" },
} as const;

export function PaymentSwitches() {
  const { data, error, loading, reload, setData } = useLoad(() => adminApi.paymentSettings());
  const [asking, setAsking] = useState<{ service: Service; on: boolean } | null>(null);
  const toast = useToast();

  if (error) return <ErrorBox message={`Couldn't load the payment switches. ${error}`} onRetry={reload} />;

  if (loading && !data) return <Loading label="Loading…" />;
  if (!data) return null;

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        {(["razorpay", "stripe"] as Service[]).map((s) => (
          <SwitchCard key={s} service={s} view={data} onFlip={(on) => setAsking({ service: s, on })} />
        ))}
      </div>

      <Section title="Can people buy?" sub="What a new account sees now, in each country.">
        <ul className="divide-y" data-pay-countries>
          {data.countries.map((c) => (
            <li key={c.code} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-4 sm:px-5" data-country={c.code}>
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-semibold">{c.name}</p>
                <p className="mt-0.5 break-words text-sm text-muted-foreground">
                  {c.plans.length === 0
                    ? "No paid plan on sale."
                    : c.plans
                        .map((p) => `${p.name || p.planKey} ${money(p.amountCents, p.currency)}${c.canBuy && p.service === "NONE" ? " (can't be bought)" : ""}`)
                        .join(" · ")}
                </p>
                {reasonsOf(c).map((why) => (
                  <p key={why} className="mt-1 text-sm text-amber-800 dark:text-amber-300" data-why-not>
                    {why}
                  </p>
                ))}
              </div>
              {c.canBuy ? <Pill tone="ok">Yes, through {servicesOf(c.plans)}</Pill> : <Pill tone="muted">No, buy buttons are hidden</Pill>}
            </li>
          ))}
        </ul>
      </Section>

      <p className="px-1 text-xs text-muted-foreground">
        People already paying aren't affected: renewals, cancelling and refunds carry on with the switches off.
        Test users can buy even with a switch off, to try paying first.
        {data.updatedAt && (
          <>
            {" "}Last changed {fmtDate(data.updatedAt)}
            {data.updatedBy ? ` by ${data.updatedBy}` : ""}.
          </>
        )}
      </p>

      {asking && (
        <Confirm
          title={`${asking.on ? "Turn on" : "Turn off"} ${SERVICE[asking.service].name}?`}
          body={
            asking.on
              ? `New purchases for ${SERVICE[asking.service].covers} go through ${SERVICE[asking.service].name}, and their buy buttons show.`
              : `Nobody can start a new purchase for ${SERVICE[asking.service].covers}, and their buy buttons are hidden. People already paying keep their plan.`
          }
          confirmLabel={asking.on ? "Turn on" : "Turn off"}
          danger={!asking.on}
          onConfirm={() =>
            adminApi
              .setPaymentSettings(asking.service === "razorpay" ? { razorpayOn: asking.on } : { stripeOn: asking.on })
              .then((v) => {
                setData(v);
                toast.show(`${SERVICE[asking.service].name} is ${asking.on ? "on" : "off"}.`);
              })
          }
          onClose={() => setAsking(null)}
        />
      )}
      {toast.node}
    </>
  );
}

/** Why a country's plans can't be bought, each reason once. Only where buy buttons would show (India now). */
function reasonsOf(c: PaymentSettingsView["countries"][number]) {
  if (c.code !== "IN") return [];
  return [...new Set(c.plans.filter((p) => p.service === "NONE" && p.why).map((p) => p.why as string))];
}

/** "Razorpay", "Stripe" or both: who takes this country's payments. */
function servicesOf(plans: PaymentSettingsView["countries"][number]["plans"]) {
  const names = new Set(plans.filter((p) => p.service !== "NONE").map((p) => (p.service === "RAZORPAY" ? "Razorpay" : "Stripe")));
  return [...names].join(" and ");
}

/**
 * Whether Razorpay is really connected: live or test keys, and when its last
 * message (webhook) came. Those messages say who paid, renewed or got a refund.
 */
function RazorpayHealth({ r }: { r: NonNullable<PaymentSettingsView["razorpay"]> }) {
  // Refused after the last good one: the webhook's secret on Razorpay isn't the one on the server.
  const refused = !!r.lastRefusedAt && (!r.lastEventAt || r.lastRefusedAt > r.lastEventAt);
  const lines: { ok: boolean; text: ReactNode }[] = [
    r.mode === "LIVE"
      ? { ok: true, text: "Live keys: payments are real money." }
      : { ok: false, text: "Test keys: no money moves, and only test users can buy. Put the live keys on the server for real payments." },
    refused
      ? {
          ok: false,
          text: `Razorpay's messages are being refused (last one ${fromNow(r.lastRefusedAt)}): the webhook secret in Razorpay isn't the one on the server. ${r.mode === "LIVE" ? "Live mode has its own webhook and secret." : ""}`,
        }
      : r.lastEventAt
        ? { ok: true, text: `Razorpay's messages come through. Last one ${fromNow(r.lastEventAt)}.` }
        : {
            ok: false,
            text: `No message from Razorpay yet${r.mode === "LIVE" ? " in live mode. The webhook has to be added in live mode too" : ""}. It arrives with the first payment.`,
          },
  ];
  return (
    <ul className="mt-3 space-y-1.5 text-sm" data-razorpay-health>
      {lines.map((l, i) => (
        <li key={i} className="flex items-start gap-2">
          <span className={`mt-[0.45rem] h-2 w-2 shrink-0 rounded-full ${l.ok ? "bg-emerald-500" : "bg-amber-500"}`} role="img" aria-label={l.ok ? "Fine" : "Needs a look"} />
          <span className={l.ok ? "text-muted-foreground" : "text-amber-800 dark:text-amber-300"}>{l.text}</span>
        </li>
      ))}
    </ul>
  );
}

function SwitchCard({ service, view, onFlip }: { service: Service; view: PaymentSettingsView; onFlip: (on: boolean) => void }) {
  const on = service === "razorpay" ? view.razorpayOn : view.stripeOn;
  const setUp = service === "razorpay" ? view.razorpaySetUp : view.stripeSetUp;
  const { name, covers } = SERVICE[service];
  const id = `pay-switch-${service}`;
  return (
    <div className="px-card flex items-start justify-between gap-4 p-4 sm:p-5" data-pay-switch={service}>
      <div className="min-w-0">
        <label htmlFor={id} className="text-base font-semibold">
          {name}
        </label>
        <p className="text-sm text-muted-foreground">{covers}</p>
        <p className="mt-2 text-sm">
          {on && !setUp ? (
            <span className="text-amber-800 dark:text-amber-300">On, but the server has no {name} keys, so nothing can be bought through it yet.</span>
          ) : on ? (
            "On: new purchases go through it."
          ) : (
            <span className="text-muted-foreground">Off: its buy buttons are hidden.{!setUp && ` The server has no ${name} keys yet.`}</span>
          )}
        </p>
        {service === "razorpay" && setUp && view.razorpay && <RazorpayHealth r={view.razorpay} />}
      </div>
      <Switch id={id} checked={on} onCheckedChange={onFlip} aria-label={`${name} for ${covers}`} className="mt-0.5" />
    </div>
  );
}
