import { roleWords } from "@/components/admin/plainNames";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Pill, SearchInput, Section, Stat } from "@/components/admin/primitives";
import { adminApi, type JobRow } from "@/components/admin/api/adminApi";
import { Bars, countryName, DataTable, DAYS_OPTIONS, ErrorBox, fmtDay, jobStatusName, Loading, num, Toolbar, useLoad, words } from "@/components/admin/kit";
import { Page } from "@/components/admin/page";
import { PAGES } from "@/components/admin/pages";
import { Choices } from "@/components/admin/strip";

export const JOB_STATUSES = ["RUNNING", "AWAITING_APPROVAL", "WATCHING", "PENDING", "PAUSED", "COMPLETED", "FAILED", "CANCELLED"];

export function jobTone(status: string): "ok" | "warn" | "bad" | "info" | "muted" {
  if (status === "RUNNING" || status === "WATCHING") return "ok";
  if (status === "AWAITING_APPROVAL" || status === "PAUSED" || status === "PENDING") return "warn";
  if (status === "FAILED") return "bad";
  if (status === "COMPLETED") return "info";
  return "muted";
}

/** "4", or "4 of 150" while credits are off and the plan's number holds (JobRow.paidInCredits). */
export function used(j: Pick<JobRow, "paidInCredits">, spent: number, granted: number): string {
  return j.paidInCredits ? num(spent) : `${num(spent)} of ${num(granted)}`;
}

/** The hiring agent across every account: its jobs, what it got done, and what it cost. */
export function Agent() {
  const [days, setDays] = useState("30");
  const summary = useLoad(() => adminApi.agentSummary(Number(days)), [days]);
  const s = summary.data;
  const needs = (show: (x: NonNullable<typeof s>) => React.ReactNode) =>
    summary.error ? <ErrorBox message={summary.error} onRetry={summary.reload} /> : s ? show(s) : <Loading label="Loading the agent's numbers…" />;

  return (
    <Page
      page={PAGES.agent}
      show={{
        jobs: <Jobs byStatus={s?.jobsByStatus} total={s?.jobsTotal} />,
        results: (
          <>
            <Choices label="Show" value={days} onChange={setDays} options={DAYS_OPTIONS} />
            {needs((s) => (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
                <Stat label="Running now" value={num(s.jobsLive)} sub={`${num(s.jobsTotal)} jobs in all`} />
                <Stat label="New jobs" value={num(s.jobsCreated)} sub={`in ${s.days} days`} />
                <Stat label="Emails sent" value={num(s.outreachSent)} />
                <Stat label="Interviews booked" value={num(s.interviewsBooked)} />
                <Stat label="AI cost" value={`$${(s.estimatedAiCostUsd || 0).toFixed(2)}`} sub="an estimate" />
              </div>
            ))}
          </>
        ),
        candidates: needs((s) => (
          <Section title={`${num(s.candidatesTotal)} candidates`} sub="How many are at each step, on every job.">
            <div className="p-4 sm:p-5"><Bars data={s.candidatesByStage} order={Object.keys(s.candidatesByStage)} empty="No candidates yet." /></div>
          </Section>
        )),
        owners: needs((s) => (
          <Section title="Who has the most jobs">
            <DataTable
              rows={s.topOwners}
              keyOf={(o) => o.userId}
              empty="No jobs yet."
              what="people"
              cols={[
                { label: "Person", lead: true, cell: (o) => <Link to={`/users/${o.userId}`} className="break-words font-semibold hover:underline">{o.email || o.userId}</Link> },
                { label: "Jobs", right: true, cell: (o) => num(o.jobs) },
              ]}
            />
          </Section>
        )),
      }}
    />
  );
}

function Jobs({ byStatus, total }: { byStatus?: Record<string, number>; total?: number }) {
  // Home links here with ?status=FAILED.
  const [params] = useSearchParams();
  const asked = params.get("status");
  const [status, setStatus] = useState(asked && JOB_STATUSES.includes(asked) ? asked : "All");
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const navigate = useNavigate();
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);
  const { data, error, loading, reload } = useLoad(() => adminApi.agentJobs({ status, q: term }), [status, term]);
  // The counts are of every job, so they step aside while a search is on.
  const count = (k: string) => (term || !byStatus ? undefined : byStatus[k] ?? 0);

  return (
    <>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Job title or owner" />
        <Choices
          label="Show"
          value={status}
          onChange={setStatus}
          options={[
            { value: "All", label: "All jobs", n: term ? undefined : total },
            ...JOB_STATUSES.map((v) => ({ value: v, label: jobStatusName(v), n: count(v), alert: v === "FAILED" && (count(v) ?? 0) > 0 })),
          ]}
        />
      </Toolbar>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data ? (
        <Loading label="Loading jobs…" />
      ) : data ? (
        <Section title={`${num(data.length)} ${data.length === 1 ? "job" : "jobs"}`}>
          <DataTable
            rows={data}
            keyOf={(j) => j.id}
            onOpen={(j) => navigate(`/agent/${j.id}`)}
            empty="No job matches. Try another choice, or clear the search."
            what="jobs"
            cols={[
              {
                label: "Job",
                lead: true,
                cell: (j) => (
                  <>
                    <Link to={`/agent/${j.id}`} className="font-semibold hover:underline">{j.title || "Untitled job"}</Link>
                    <div className="text-xs text-muted-foreground">{[countryName(j.market), roleWords(j.decisionMode)].filter((x) => x && x !== "—").join(", ")}</div>
                  </>
                ),
              },
              { label: "Owner", cell: (j) => <Link to={`/users/${j.ownerUserId}`} className="break-words hover:underline">{j.ownerEmail || j.ownerUserId}</Link> },
              {
                label: "Status",
                cell: (j) => (
                  <>
                    <Pill tone={jobTone(j.status)}>{jobStatusName(j.status)}</Pill>
                    {j.pauseReason && <div className="mt-1 max-w-[14rem] text-xs text-muted-foreground">{roleWords(j.pauseReason)}</div>}
                  </>
                ),
              },
              { label: "Candidates", right: true, cell: (j) => num(j.candidates) },
              { label: "Emails sent", right: true, cell: (j) => <span className="whitespace-nowrap">{used(j, j.outreachSpent, j.outreachGranted)}</span> },
              { label: "Interviews booked", right: true, cell: (j) => <span className="whitespace-nowrap">{used(j, j.interviewsSpent, j.interviewsGranted)}</span> },
              { label: "Started", cell: (j) => <span className="whitespace-nowrap">{fmtDay(j.createdAt)}</span> },
            ]}
          />
        </Section>
      ) : null}
    </>
  );
}
