import { standsName } from "@/components/admin/plainNames";
import { useMemo, useState } from "react";
import { CircleAlert, ExternalLink } from "lucide-react";
import { countryChoices, CountryPill, Pill, SearchInput, Section } from "@/components/admin/primitives";
import { adminApi } from "@/components/admin/api/adminApi";
import { adminPaymentApi, type MoneyTaken, type PaymentTxnDto } from "@/components/admin/api/adminPaymentService";
import { DataTable, ErrorBox, fmtDate, Loading, money, num, PlanPill, Toolbar, useLoad, words } from "@/components/admin/kit";
import { Page, useTab } from "@/components/admin/page";
import { PAGES } from "@/components/admin/pages";
import { PaymentSwitches } from "@/components/admin/PaymentSwitches";
import { Choices } from "@/components/admin/strip";
import { AiCosts, Costs, CostsPerPerson, PricesWePay, type SpendProps } from "./Spend";

/** Money in, and money out: payments, who can pay, and what it costs us to run the app. */
export function Money() {
  const [tab] = useTab(PAGES.money.parts.map((p) => p.id));
  const [days, setDays] = useState("30");
  // The four cost parts read one report: asked for once, when the first of them opens.
  const costs = ["costs", "ai", "accounts", "prices"].includes(tab);
  const spend = useLoad(() => (costs ? adminApi.spend(Number(days)) : Promise.resolve(null)), [days, costs]);
  const report: SpendProps = { days, setDays, ...spend };
  return (
    <Page
      page={PAGES.money}
      show={{
        payments: <Payments />,
        taking: <PaymentSwitches />,
        costs: <Costs {...report} />,
        ai: <AiCosts {...report} />,
        accounts: <CostsPerPerson {...report} />,
        prices: <PricesWePay {...report} />,
      }}
    />
  );
}

const paid = (p: PaymentTxnDto) => p.status?.toLowerCase() === "paid";
const KINDS: Record<string, (p: PaymentTxnDto) => boolean> = {
  real: (p) => !p.test,
  back: (p) => !p.test && !paid(p),
  test: (p) => !!p.test,
};

function Payments() {
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("");
  const [show, setShow] = useState("real");
  const { data, error, loading, reload } = useLoad(() => adminPaymentApi.getLedger());

  const found = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data?.transactions || []).filter((p) => !term || p.payer.toLowerCase().includes(term) || p.txnId.toLowerCase().includes(term));
  }, [data, q]);

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !data) return <Loading label="Loading payments…" />;

  const isShown = KINDS[show];
  const isHere = (p: PaymentTxnDto) => !country || p.country === country;
  const rows = found.filter((p) => isShown(p) && isHere(p));
  const tests = data.testCount ?? 0;
  const todo = data.transactions.filter((p) => p.todo);
  const count = (kind: string) => found.filter((p) => isHere(p) && KINDS[kind](p)).length;

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4" data-money-taken>
        {data.taken ? (
          data.taken.map((t) => <Taken key={t.service + t.currency} t={t} />)
        ) : (
          <Taken t={{ service: "", currency: "USD", amountMinor: Math.round((data.totalRevenue ?? 0) * 100), refundedMinor: 0, payments: data.transactionCount }} />
        )}
      </div>

      {todo.length > 0 && (
        <Section title={`${num(todo.length)} ${todo.length === 1 ? "payment needs" : "payments need"} you`}>
          <ul className="divide-y" data-money-todo>
            {todo.map((p) => (
              <li key={p.txnId} className="flex items-start gap-3 px-4 py-3.5 text-sm sm:px-5">
                <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-700 dark:text-rose-300" aria-hidden />
                <div className="min-w-0">
                  <p className="break-words font-semibold">
                    {p.payer}, {amountOf(p)}
                  </p>
                  <p>{p.todo}</p>
                  <p className="break-all text-xs text-muted-foreground">Payment id {p.txnId}</p>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Email or payment id" />
        <Choices
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            { value: "real", label: "Payments", n: count("real") },
            { value: "back", label: "Refunded or failed", n: count("back") },
            ...(tests > 0 ? [{ value: "test", label: "Test payments", n: count("test") }] : []),
          ]}
        />
        <Choices label="Country" value={country} onChange={setCountry} options={countryChoices(data.transactions.map((p) => p.country)).map(({ n: _all, ...c }) => ({ ...c, n: found.filter((p) => isShown(p) && (!c.value || p.country === c.value)).length }))} />
      </Toolbar>

      <Section
        title={`${num(rows.length)} ${show === "test" ? "test " : ""}${rows.length === 1 ? "payment" : "payments"}`}
        sub={show === "test" ? "Made while testing, or not confirmed as real by the payment service. No money was taken, so they count nowhere." : undefined}
      >
        <DataTable
          rows={rows}
          keyOf={(p) => p.txnId}
          empty={
            show === "real" && data.transactionCount === 0 && !q && !country
              ? `Nobody has paid yet.${tests > 0 ? ` The ${tests === 1 ? "payment" : `${num(tests)} payments`} made while testing ${tests === 1 ? "is" : "are"} under Test payments.` : ""}`
              : data.transactions.length
                ? "Nothing matches. Try another choice, or clear the search."
                : "Nobody has paid yet."
          }
          what="payments"
          cols={[
            { label: "Who paid", lead: true, cell: (p) => <span className="break-words font-semibold">{p.payer}</span> },
            {
              label: "Amount",
              cell: (p) => (
                <span className="whitespace-nowrap">
                  <span className="font-semibold tabular-nums">{amountOf(p)}</span>
                  {!!p.refunded && p.refunded < p.amount && <span className="block text-xs text-muted-foreground">{money(Math.round(p.refunded * 100), p.currency || "usd")} given back</span>}
                </span>
              ),
            },
            { label: "What for", cell: (p) => <PlanPill planKey={p.role} /> },
            { label: "Through", cell: (p) => serviceName(p.service) },
            { label: "Status", cell: (p) => (p.test ? <Pill tone="warn">Test</Pill> : <Pill tone={paid(p) ? "ok" : "bad"}>{p.status ? standsName(p.status) : "Unknown"}</Pill>) },
            {
              label: "Country",
              cell: (p) => (
                <>
                  <CountryPill c={p.country} />
                  {p.billTo && (
                    <span className="mt-1 block max-w-[14rem] break-words text-xs text-muted-foreground" data-bill-to>
                      {[p.billTo.name, p.billTo.city, p.billTo.state].filter(Boolean).join(", ")}
                      {p.billTo.kind === "INDIVIDUAL" && <span className="block">An individual</span>}
                      {p.billTo.taxId && <span className="block">Tax number {p.billTo.taxId}</span>}
                    </span>
                  )}
                </>
              ),
            },
            { label: "When", cell: (p) => (p.ts ? fmtDate(p.ts) : "Unknown") },
            {
              label: "Receipt",
              cell: (p) =>
                p.invoiceUrl ? (
                  <a href={p.invoiceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                    Open <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </a>
                ) : (
                  <span className="text-muted-foreground">—</span>
                ),
            },
            { label: "Payment id", tech: true, cell: (p) => <span className="break-words font-mono text-xs">{p.txnId}</span> },
          ]}
        />
      </Section>
    </>
  );
}

const amountOf = (p: PaymentTxnDto) => money(Math.round(p.amount * 100), p.currency || "usd");
const serviceName = (s?: string | null) => (s === "RAZORPAY" ? "Razorpay" : s === "STRIPE" ? "Stripe" : s ? words(s) : "—");

/** What one service has taken in one currency: Razorpay's rupees, its dollars, its riyals, Stripe's dollars. */
function Taken({ t }: { t: MoneyTaken }) {
  return (
    <div className="px-card p-4 sm:p-5" data-taken={t.service}>
      <p className="text-sm font-semibold text-muted-foreground">{t.service ? serviceName(t.service) : "Taken so far"}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums tracking-[-0.03em]">{money(t.amountMinor, t.currency)}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {t.payments === 0 ? "No payment yet" : `From ${num(t.payments)} ${t.payments === 1 ? "payment" : "payments"}`}
        {t.refundedMinor > 0 && `, after ${money(t.refundedMinor, t.currency)} given back`}
      </p>
    </div>
  );
}
