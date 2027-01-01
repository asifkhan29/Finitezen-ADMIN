import { useState } from "react";

import { adminSalesApi, type Line } from "@/components/admin/api/adminSalesApi";
import { Btn, DataTable, DayColumns, DAYS_OPTIONS, Empty, ErrorBox, Loading, num, usd, useLoad } from "@/components/admin/kit";
import { Section, Stat } from "@/components/admin/primitives";
import { Choices } from "@/components/admin/strip";
import { Entry } from "./Sales";

const rate = (n: number, of: number) => (of > 0 ? `${((n / of) * 100).toFixed(1).replace(/\.0$/, "")}%` : "—");

export function SalesReport() {
  const [days, setDays] = useState("30");
  const { data, error, loading, reload } = useLoad(() => adminSalesApi.report(days), [days]);
  const f = data?.all;
  const steps: [string, number, number][] = f
    ? [["Written to", f.written, f.written], ["Mail arrived", f.written - f.bounced, f.written], ["Answered", f.answered, f.written], ["Interested", f.interested, f.written], ["Signed up", f.signedUp, f.written], ["Started the trial", f.trials, f.written], ["Bought a plan", f.paid, f.written]]
    : [];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Choices label="Show" value={days} onChange={setDays} options={[...DAYS_OPTIONS, { value: "365", label: "Last year" }]} />
        {data && <Btn onClick={() => download(data.strategies, data.sources, data.cities, days)}>Download as CSV</Btn>}
      </div>
      {error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : !data || !f ? (
        <Loading />
      ) : (
        <div className={`space-y-4 ${loading ? "opacity-60" : ""}`}>
          <Section title="From stranger to customer" sub={data.honest}>
            {f.written === 0 ? (
              <Empty>Nobody was written to in this time.</Empty>
            ) : (
              <ul className="space-y-1.5 p-4 sm:p-5">
                {steps.map(([name, n, of]) => (
                  <li key={name} className="grid grid-cols-[minmax(0,8.5rem)_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[minmax(0,11rem)_1fr_auto]">
                    <span>{name}</span>
                    <span className="px-meter !h-2.5"><span style={{ width: `${of ? (n / of) * 100 : 0}%` }} /></span>
                    <span className="min-w-20 text-right tabular-nums"><b className="font-semibold">{num(n)}</b> <span className="text-muted-foreground">{rate(n, of)}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Stat label="Mails sent" value={num(data.emails)} />
            <Stat label="AI" value={usd(data.aiCost)} sub={`${num(data.aiCalls)} questions`} />
            <Stat label="Searches" value={usd(data.searchCost)} sub={`${num(data.searches)} searches, ${num(data.apollo)} Apollo credits`} />
            <Stat label="Cost per interested person" value={f.interested ? usd((data.aiCost + data.searchCost) / f.interested) : "—"} sub="AI and searches only" />
          </div>
          <Table title="By strategy" rows={data.strategies} what="Strategy" />
          <Table title="By where they were found" rows={data.sources} what="Found" />
          <Table title="By way of writing" rows={data.channels} what="Way" />
          <Table title="By city" rows={data.cities} what="City" />
          <Section title="Answers day by day"><div className="p-4 sm:p-5"><DayColumns byDay={Object.fromEntries(data.byDay.map((d) => [d.day, d.answers]))} what="answers" /></div></Section>
          <Section title="Monday reports" sub="The last twelve weeks.">
            {data.weeks.length === 0 ? <Empty>The first one is written on the next Monday.</Empty> : <ul className="divide-y">{data.weeks.map((n) => <Entry key={n.id} n={n} />)}</ul>}
          </Section>
        </div>
      )}
    </>
  );
}

function Table({ title, rows, what }: { title: string; rows: Line[]; what: string }) {
  if (rows.length === 0) return null;
  return (
    <Section title={title}>
      <DataTable<Line>
        rows={rows}
        keyOf={(r) => r.name}
        cols={[
          { label: what, lead: true, cell: (r) => <span className="font-semibold">{r.name}</span> },
          { label: "Written to", right: true, cell: (r) => num(r.numbers.written) },
          { label: "Answered", right: true, cell: (r) => num(r.numbers.answered) },
          { label: "Interested", right: true, cell: (r) => <>{num(r.numbers.interested)} <span className="text-xs text-muted-foreground">{rate(r.numbers.interested, r.numbers.written)}</span></> },
          { label: "Signed up", right: true, cell: (r) => num(r.numbers.signedUp) },
          { label: "Trial", right: true, cell: (r) => num(r.numbers.trials) },
          { label: "Paid", right: true, cell: (r) => num(r.numbers.paid) },
          { label: "Said stop", right: true, cell: (r) => num(r.numbers.stopped) },
        ]}
      />
    </Section>
  );
}

function download(strategies: Line[], sources: Line[], cities: Line[], days: string) {
  // A name that begins with = + - @ would run as a formula in Excel.
  const cell = (s: string) => `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  const rows = [["Table", "Name", "Written to", "Came back", "Answered", "Interested", "Said stop", "Signed up", "Trial", "Paid"].join(",")];
  for (const [table, lines] of [["Strategy", strategies], ["Found", sources], ["City", cities]] as const) {
    for (const { name, numbers: n } of lines) rows.push([cell(table), cell(name), n.written, n.bounced, n.answered, n.interested, n.stopped, n.signedUp, n.trials, n.paid].join(","));
  }
  const url = URL.createObjectURL(new Blob(["\ufeff" + rows.join("\r\n")], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `sales-${days}-days.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
