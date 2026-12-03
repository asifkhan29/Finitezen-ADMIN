import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Pill, SearchInput, Section, Td, Th } from "@/components/admin/primitives";
import { adminApi, PLAN_KEYS, PLAN_LABEL, SOURCE_LABEL } from "@/components/admin/api/adminApi";
import { Empty, ErrorBox, fmtDay, fromNow, Loading, PageTitle, PlanPill, Select, SourcePill, useLoad, words } from "@/components/admin/kit";

/** Who is on which plan, where it comes from, and when it ends. Changes are made on the person's page. */
export function Subscriptions() {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [plan, setPlan] = useState("All");
  const [source, setSource] = useState("All");

  // Search on the server, a moment after typing stops.
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  const { data, error, loading, reload } = useLoad(() => adminApi.subscriptions({ q: term, plan, source }), [term, plan, source]);

  const soon = (v?: string | null) => !!v && new Date(v).getTime() - Date.now() < 7 * 86400000 && new Date(v).getTime() > Date.now();

  return (
    <div className="space-y-4">
      <PageTitle title="Subscriptions" sub={data ? `${data.length} shown · open a person to change their plan` : "Who is on which plan"}>
        <SearchInput value={q} onChange={setQ} placeholder="Name, email or id" />
        <Select label="Plan" value={plan} onChange={setPlan} options={[{ value: "All", label: "Every plan" }, ...PLAN_KEYS.map((k) => ({ value: k, label: PLAN_LABEL[k] }))]} />
        <Select
          label="Where the plan comes from"
          value={source}
          onChange={setSource}
          options={[{ value: "All", label: "Any source" }, ...Object.entries(SOURCE_LABEL).map(([value, label]) => ({ value, label }))]}
        />
      </PageTitle>

      {error && <ErrorBox message={error} onRetry={reload} />}

      <Section title="Subscriptions">
        {loading && !data ? (
          <Loading label="Loading subscriptions…" />
        ) : !data || data.length === 0 ? (
          <Empty>Nothing matches.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <Th>Person</Th>
                  <Th>Plan</Th>
                  <Th>From</Th>
                  <Th>Ends</Th>
                  <Th>Status</Th>
                  <Th className="text-right"> </Th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.map((s) => (
                  <tr key={s.userId} className="transition-colors hover:bg-muted/30">
                    <Td>
                      <Link to={`/users/${s.userId}`} className="font-medium hover:underline">{s.name || s.email}</Link>
                      <div className="max-w-[240px] truncate text-[11px] text-muted-foreground" title={s.email}>{s.email}</div>
                    </Td>
                    <Td><PlanPill planKey={s.planKey} name={s.planName} /></Td>
                    <Td>
                      <SourcePill source={s.source} />
                      {s.source === "ADMIN_GRANT" && s.adminGrantNote && <div className="mt-1 max-w-[180px] truncate text-[11px] text-muted-foreground" title={s.adminGrantNote}>{s.adminGrantNote}</div>}
                    </Td>
                    <Td className="whitespace-nowrap">
                      {s.endsAt ? (
                        <>
                          <div className={soon(s.endsAt) ? "font-medium text-amber-700 dark:text-amber-400" : ""}>{fmtDay(s.endsAt)}</div>
                          <div className="text-[11px] text-muted-foreground">{fromNow(s.endsAt)}</div>
                        </>
                      ) : (
                        <span className="text-muted-foreground">No end</span>
                      )}
                    </Td>
                    <Td>
                      <div className="flex flex-col items-start gap-1">
                        <span className="text-xs">{words(s.status)}</span>
                        {s.cancelAtPeriodEnd && <Pill tone="warn">Cancels at period end</Pill>}
                        {!s.entitled && s.planKey !== "FREE" && <Pill tone="bad">Not active</Pill>}
                      </div>
                    </Td>
                    <Td className="text-right">
                      <Link to={`/users/${s.userId}`} className="text-xs font-medium text-primary hover:underline">Manage</Link>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}
