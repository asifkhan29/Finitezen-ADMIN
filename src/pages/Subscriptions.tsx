import { standsName } from "@/components/admin/plainNames";
import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Person, Pill, SearchInput, Section } from "@/components/admin/primitives";
import { adminApi, PLAN_FILTERS, PLAN_LABEL, planCodeOf, planFilterLabel, PlanMovePerson, PlanMoveRecord, SOURCE_LABEL } from "@/components/admin/api/adminApi";
import { DataTable, ErrorBox, fmtDay, fromNow, Loading, num, PlanPill, SourcePill, Toolbar, useLoad, words } from "@/components/admin/kit";
import { Choices } from "@/components/admin/strip";

const PLAN_OPTIONS = [{ value: "All", label: "Every plan" }, ...PLAN_FILTERS.map((k) => ({ value: k, label: planFilterLabel(k) }))];
const SOURCE_OPTIONS = [{ value: "All", label: "Any way" }, ...Object.entries(SOURCE_LABEL).filter(([value]) => value !== "RAZORPAY_TEST").map(([value, label]) => ({ value, label }))];

/** Who is on which plan, where it comes from, and when it ends. Changes are made on the person's page. */
export function Subscriptions() {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [plan, setPlan] = useState("All");
  const [source, setSource] = useState("All");
  const navigate = useNavigate();

  // Search on the server, a moment after typing stops.
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  const { data, error, loading, reload } = useLoad(() => adminApi.subscriptions({ q: term, plan, source }), [term, plan, source]);

  const soon = (v?: string | null) => !!v && new Date(v).getTime() - Date.now() < 7 * 86400000 && new Date(v).getTime() > Date.now();

  return (
    <>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Name, email or id" />
        <Choices label="Plan" value={plan} onChange={setPlan} options={PLAN_OPTIONS} />
        <Choices label="How they got it" value={source} onChange={setSource} options={SOURCE_OPTIONS} />
      </Toolbar>

      {error && <ErrorBox message={error} onRetry={reload} />}

      <PlanMoveReport />

      {loading && !data ? (
        <Loading label="Loading plans…" />
      ) : data ? (
        <Section title={`${num(data.length)} ${data.length === 1 ? "person" : "people"}`}>
          <DataTable
            rows={data}
            keyOf={(s) => s.userId}
            onOpen={(s) => navigate(`/users/${s.userId}`)}
            empty="No one matches. Try another choice, or clear the search."
            what="people"
            cols={[
              {
                label: "Person",
                lead: true,
                cell: (s) => (
                  <Link to={`/users/${s.userId}`} className="block hover:underline"><Person name={s.name} email={s.email} /></Link>
                ),
              },
              { label: "Plan", cell: (s) => <PlanPill planKey={s.planKey} name={s.planName} /> },
              {
                label: "How they got it",
                cell: (s) => (
                  <>
                    <SourcePill source={s.source} test={s.paidInTest} />
                    {s.source === "ADMIN_GRANT" && s.adminGrantNote && <div className="mt-1 max-w-[14rem] text-xs text-muted-foreground">{s.adminGrantNote}</div>}
                  </>
                ),
              },
              {
                label: "Ends",
                cell: (s) =>
                  s.endsAt ? (
                    <>
                      <div className={soon(s.endsAt) ? "font-semibold text-amber-700 dark:text-amber-400" : ""}>{fmtDay(s.endsAt)}</div>
                      <div className="text-xs text-muted-foreground">{fromNow(s.endsAt)}</div>
                    </>
                  ) : (
                    <span className="text-muted-foreground">No end</span>
                  ),
              },
              {
                label: "Status",
                cell: (s) => (
                  <div className="flex flex-col items-end gap-1 md:items-start">
                    <span>{standsName(s.status)}</span>
                    {s.cancelAtPeriodEnd && <Pill tone="warn">Stops at the end date</Pill>}
                    {!s.entitled && planCodeOf(s.planKey) !== "FREE" && <Pill tone="bad">Not active</Pill>}
                  </div>
                ),
              },
            ]}
          />
        </Section>
      ) : null}
    </>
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
    <div className={quiet ? "tech" : ""}>
    <Section
      title="Plan move, December 2026"
      action={
        <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} /> {open ? "Hide" : "Details"}
        </button>
      }
    >
      <div className="space-y-3 p-4 text-sm sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={done ? "ok" : "warn"}>{done ? "Done" : standsName(data.status)}</Pill>
          <span className="text-muted-foreground">
            {data.finishedAt ? `Finished ${fmtDay(data.finishedAt)}` : data.startedAt ? `Started ${fmtDay(data.startedAt)}` : ""}
          </span>
        </div>
        <p>
          {r.accountsChecked ?? 0} accounts checked, <b>{r.movedToFree ?? 0}</b> moved to Free
          {from.length > 0 && <span className="text-muted-foreground"> ({from.join(", ")})</span>}, {kept.length} kept on Starter (TalentVision).
        </p>
        {payers.length > 0 && (
          <p className="px-note px-4 py-3 text-[13px]">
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
      <ul className="mt-1 divide-y rounded-2xl border text-xs">
        {people.map((p) => (
          <li key={p.userId} className="flex flex-col gap-0.5 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <Link to={`/users/${p.userId}`} className="min-w-0 break-all font-medium hover:underline" title={p.email || p.userId}>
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
