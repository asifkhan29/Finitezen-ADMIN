import { useState } from "react";
import { Section } from "@/components/admin/primitives";
import { adminVisitsApi, type SourceRow, type VisitCount } from "@/components/admin/api/adminVisitsService";
import { Bars, DAYS_OPTIONS, DataTable, DayColumns, Empty, ErrorBox, Loading, num, useLoad } from "@/components/admin/kit";
import { Choices } from "@/components/admin/strip";

const map = (rows: VisitCount[]) => Object.fromEntries(rows.filter((r) => r.people > 0).map((r) => [r.name, r.people]));

const PERIODS = [{ value: "1", label: "Today" }, ...DAYS_OPTIONS, { value: "365", label: "Last year" }];

/** How many different people opened the public site, and what brought them. */
export function Visitors() {
  const [days, setDays] = useState("30");
  const { data: v, error, loading, reload } = useLoad(() => adminVisitsApi.get(Number(days)), [days]);
  return (
    <>
      <Choices label="Show" value={days} onChange={setDays} options={PERIODS} />
      {error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : !v ? (
        <Loading label="Loading the visitors…" />
      ) : (
        <div className={`space-y-4 transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading}>
          <Section title={`${num(v.people)} unique ${v.people === 1 ? "visitor" : "visitors"} ${v.days === 1 ? "today" : `in ${v.days} days, ${num(v.today)} today`}`}>
            <DataTable<SourceRow>
              rows={v.sources.filter((s) => s.people || s.signups || s.trials || s.paid)}
              keyOf={(s) => s.name}
              empty="No visitors counted yet. Counting starts once the new site is live."
              what="places"
              cols={[
                { label: "Came from", lead: true, cell: (s) => <span className="font-semibold">{s.name}</span> },
                // Accounts we know nothing about have no visits to count.
                { label: "Visitors", right: true, cell: (s) => (s.name === "Not known" ? "—" : num(s.people)) },
                { label: "Signed up", right: true, cell: (s) => num(s.signups) },
                { label: "Started the trial", right: true, cell: (s) => num(s.trials) },
                { label: "Paid", right: true, cell: (s) => num(s.paid) },
              ]}
            />
            <p className="border-t px-4 py-3 text-xs text-muted-foreground sm:px-5">
              One person counts once in each row. Someone who came in two ways is in both, so the rows can add up to more than
              the total. Days here start at midnight UTC (5:30 in the morning in India).
            </p>
          </Section>
          <Section title="Visitors each day">
            <div className="p-4 sm:p-5">{v.people > 0 ? <Columns byDay={v.byDay} /> : <Empty>No visitors in this period.</Empty>}</div>
          </Section>
          <Named title="Other sites that sent people" rows={v.sites} />
          <Named title="Campaigns (utm_campaign in the link)" rows={v.campaigns} />
          <Named title="The first page they opened" rows={v.pages} />
        </div>
      )}
    </>
  );
}

const Columns = ({ byDay }: { byDay: Record<string, number> }) => <DayColumns byDay={byDay} what="daily visitors" />;

function Named({ title, rows }: { title: string; rows: VisitCount[] }) {
  if (rows.length === 0) return null;
  return (
    <Section title={title}>
      <div className="p-4 sm:p-5">
        <Bars data={map(rows)} name={(k) => k} />
      </div>
    </Section>
  );
}
