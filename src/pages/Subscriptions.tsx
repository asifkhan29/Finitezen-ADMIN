import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Link } from "react-router-dom";
import { Pill, SearchInput, Section, Td, Th } from "@/components/admin/primitives";
import { adminApi, PLAN_FILTERS, PLAN_LABEL, planCodeOf, planFilterLabel, PlanMovePerson, PlanMoveRecord, SOURCE_LABEL } from "@/components/admin/api/adminApi";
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
        <Select label="Plan" value={plan} onChange={setPlan} options={[{ value: "All", label: "Every plan" }, ...PLAN_FILTERS.map((k) => ({ value: k, label: planFilterLabel(k) }))]} />
        <Select
          label="Where the plan comes from"
          value={source}
          onChange={setSource}
          options={[{ value: "All", label: "Any source" }, ...Object.entries(SOURCE_LABEL).map(([value, label]) => ({ value, label }))]}
        />
      </PageTitle>

      {error && <ErrorBox message={error} onRetry={reload} />}

      <PlanMoveReport />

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
                      <div className="max-w-[240px] truncate text-xs text-muted-foreground" title={s.email}>{s.email}</div>
                    </Td>
                    <Td><PlanPill planKey={s.planKey} name={s.planName} /></Td>
                    <Td>
                      <SourcePill source={s.source} />
                      {s.source === "ADMIN_GRANT" && s.adminGrantNote && <div className="mt-1 max-w-[180px] truncate text-xs text-muted-foreground" title={s.adminGrantNote}>{s.adminGrantNote}</div>}
                    </Td>
                    <Td className="whitespace-nowrap">
                      {s.endsAt ? (
                        <>
                          <div className={soon(s.endsAt) ? "font-medium text-amber-700 dark:text-amber-400" : ""}>{fmtDay(s.endsAt)}</div>
                          <div className="text-xs text-muted-foreground">{fromNow(s.endsAt)}</div>
                        </>
                      ) : (
                        <span className="text-muted-foreground">No end</span>
                      )}
                    </Td>
                    <Td>
                      <div className="flex flex-col items-start gap-1">
                        <span className="text-xs">{words(s.status)}</span>
                        {s.cancelAtPeriodEnd && <Pill tone="warn">Cancels at period end</Pill>}
                        {!s.entitled && planCodeOf(s.planKey) !== "FREE" && <Pill tone="bad">Not active</Pill>}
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

/**
 * What the December 2026 plan move did (it runs once, at the first start after
 * deploy): everyone to Free except TalentVision, who got Freelancer Pro. Stripe
 * payers were moved too but are still billed: each is listed, to cancel in
 * Stripe or here. Nothing shows before the move has run.
 */
function PlanMoveReport() {
  const { data, error } = useLoad<PlanMoveRecord | null>(() => adminApi.planMove(), []);
  const [open, setOpen] = useState(false);
  if (error) return <p className="tech text-xs text-muted-foreground">Couldn't read the plan move report: {error}</p>;
  if (!data) return null;
  const r = data.report || {};
  const payers = r.stripePayersMoved || [];
  const kept = r.talentVision || [];
  const problems = r.problems || [];
  const done = (data.status || "").toUpperCase() === "DONE";
  const from = Object.entries(r.movedFrom || {}).map(([k, n]) => `${n} from ${PLAN_LABEL[planCodeOf(k)] || k}`);

  // A finished move with nothing left to do is history: shown only with technical details on.
  const quiet = done && payers.length === 0 && problems.length === 0;

  return (
    <div className={quiet ? "tech block" : ""}>
    <Section
      title="Plan move, December 2026"
      action={
        <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} /> {open ? "Hide" : "Details"}
        </button>
      }
    >
      <div className="space-y-3 p-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={done ? "ok" : "warn"}>{done ? "Done" : words(data.status)}</Pill>
          <span className="text-muted-foreground">
            {data.finishedAt ? `Finished ${fmtDay(data.finishedAt)}` : data.startedAt ? `Started ${fmtDay(data.startedAt)}` : ""}
          </span>
        </div>
        <p>
          {r.accountsChecked ?? 0} accounts checked, <b>{r.movedToFree ?? 0}</b> moved to Free
          {from.length > 0 && <span className="text-muted-foreground"> ({from.join(", ")})</span>}, {kept.length} kept on Starter (TalentVision).
        </p>
        {payers.length > 0 && (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            {payers.length} {payers.length === 1 ? "person pays" : "people pay"} through Stripe and {payers.length === 1 ? "is" : "are"} still billed. Their next renewal puts the plan they pay for back: cancel each one in Stripe, or open them here and choose Cancel at period end.
          </p>
        )}
        {problems.length > 0 && <p className="text-xs text-rose-700 dark:text-rose-400">{problems.length} could not be moved: see Details.</p>}

        {open && (
          <div className="space-y-4 pt-1">
            {payers.length > 0 && <People title="Still billed by Stripe" people={payers} show={(p) => (p.renews ? `renews ${fmtDay(p.renews)}` : "")} />}
            {kept.length > 0 && <People title="TalentVision" people={kept} show={(p) => p.result || ""} />}
            {(r.planRows || []).length > 0 && (
              <div>
                <h3 className="text-xs font-medium text-muted-foreground">Plan rows</h3>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">{(r.planRows || []).map((l) => <li key={l}>{l}</li>)}</ul>
              </div>
            )}
            {(r.rolesCorrected ?? 0) > 0 && <p className="text-xs text-muted-foreground">{r.rolesCorrected} account roles corrected to match their plan.</p>}
            {problems.length > 0 && (
              <div>
                <h3 className="text-xs font-medium text-muted-foreground">Problems</h3>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">{problems.map((l, i) => <li key={i} className="break-words">{l}</li>)}</ul>
              </div>
            )}
          </div>
        )}
      </div>
    </Section>
    </div>
  );
}

function People({ title, people, show }: { title: string; people: PlanMovePerson[]; show: (p: PlanMovePerson) => string }) {
  return (
    <div>
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      <ul className="mt-1 divide-y rounded-lg border text-xs">
        {people.map((p) => (
          <li key={p.userId} className="flex flex-col gap-0.5 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <Link to={`/users/${p.userId}`} className="min-w-0 truncate font-medium hover:underline" title={p.email || p.userId}>
              {p.email || p.userId}
            </Link>
            <span className="text-muted-foreground sm:text-right">
              {p.was ? `was ${PLAN_LABEL[planCodeOf(p.was)] || p.was}` : ""}
              {p.was && show(p) ? " · " : ""}
              {show(p)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
