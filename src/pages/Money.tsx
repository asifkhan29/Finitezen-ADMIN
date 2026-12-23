import { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { countryChoices, CountryPill, Pill, SearchInput, Section } from "@/components/admin/primitives";
import { adminApi } from "@/components/admin/api/adminApi";
import { adminPaymentApi, type PaymentTxnDto } from "@/components/admin/api/adminPaymentService";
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

function Payments() {
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("");
  const [show, setShow] = useState("all");
  const { data, error, loading, reload } = useLoad(() => adminPaymentApi.getLedger());

  const found = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data?.transactions || []).filter((p) => !term || p.payer.toLowerCase().includes(term) || p.txnId.toLowerCase().includes(term));
  }, [data, q]);

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !data) return <Loading label="Loading payments…" />;

  const isShown = (p: PaymentTxnDto) => show === "all" || paid(p) === (show === "paid");
  const isHere = (p: PaymentTxnDto) => !country || p.country === country;
  const rows = found.filter((p) => isShown(p) && isHere(p));
  const converted = data.transactions.some((t) => t.currency && t.currency.toUpperCase() !== "USD");

  return (
    <>
      <div className="px-card flex flex-wrap items-baseline gap-x-3 gap-y-1 p-4 sm:p-5">
        <span className="text-3xl font-semibold tracking-[-0.03em]">
          ${(data.totalRevenue ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </span>
        <span className="text-sm text-muted-foreground">
          taken so far, from {num(data.transactionCount)} {data.transactionCount === 1 ? "payment" : "payments"}.
          {converted && " Rupees and riyals are counted in US dollars at an approximate rate."}
        </span>
      </div>

      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Email or payment id" />
        <Choices
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            { value: "all", label: "Everything", n: found.filter(isHere).length },
            { value: "paid", label: "Paid", n: found.filter((p) => isHere(p) && paid(p)).length },
            { value: "other", label: "Refunded or failed", n: found.filter((p) => isHere(p) && !paid(p)).length },
          ]}
        />
        <Choices label="Country" value={country} onChange={setCountry} options={countryChoices(data.transactions.map((p) => p.country)).map(({ n: _all, ...c }) => ({ ...c, n: found.filter((p) => isShown(p) && (!c.value || p.country === c.value)).length }))} />
      </Toolbar>

      <Section title={`${num(rows.length)} ${rows.length === 1 ? "payment" : "payments"}`}>
        <DataTable
          rows={rows}
          keyOf={(p) => p.txnId}
          empty={data.transactions.length ? "Nothing matches. Try another choice, or clear the search." : "No payments yet."}
          what="payments"
          cols={[
            { label: "Who paid", lead: true, cell: (p) => <span className="break-words font-semibold">{p.payer}</span> },
            { label: "Amount", cell: (p) => <span className="whitespace-nowrap font-semibold tabular-nums">{money(Math.round(p.amount * 100), p.currency || "usd")}</span> },
            { label: "What for", cell: (p) => <PlanPill planKey={p.role} /> },
            { label: "Status", cell: (p) => <Pill tone={paid(p) ? "ok" : "bad"}>{p.status ? words(p.status) : "Unknown"}</Pill> },
            { label: "Country", cell: (p) => <CountryPill c={p.country} /> },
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
