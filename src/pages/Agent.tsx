import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Pill, SearchInput, Section, Stat, Td, Th } from "@/components/admin/primitives";
import { adminApi } from "@/components/admin/api/adminApi";
import { Bars, DAYS_OPTIONS, Empty, ErrorBox, fmtDay, Loading, num, PageTitle, Select, useLoad, words } from "@/components/admin/kit";

export const JOB_STATUSES = ["PENDING", "RUNNING", "WATCHING", "AWAITING_APPROVAL", "PAUSED", "COMPLETED", "FAILED", "CANCELLED"];

export function jobTone(status: string): "ok" | "warn" | "bad" | "info" | "muted" {
  if (status === "RUNNING" || status === "WATCHING") return "ok";
  if (status === "AWAITING_APPROVAL" || status === "PAUSED" || status === "PENDING") return "warn";
  if (status === "FAILED") return "bad";
  if (status === "COMPLETED") return "info";
  return "muted";
}

/** The hiring agent across every account: what's running, what it sent, what it cost. */
export function Agent() {
  const [days, setDays] = useState("30");
  const [status, setStatus] = useState("All");
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  const summary = useLoad(() => adminApi.agentSummary(Number(days)), [days]);
  const jobs = useLoad(() => adminApi.agentJobs({ status, q: term }), [status, term]);
  const s = summary.data;

  return (
    <div className="space-y-4">
      <PageTitle title="Hiring agent" sub="Jobs on every account. Read only — the owner runs, pauses and approves them.">
        <Select label="Period" value={days} onChange={setDays} options={DAYS_OPTIONS} />
      </PageTitle>

      {summary.error && <ErrorBox message={summary.error} onRetry={summary.reload} />}
      {summary.loading && !s ? (
        <Loading label="Loading the agent's numbers…" />
      ) : s ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Stat tone="brand" label="Running now" value={num(s.jobsLive)} sub={`${num(s.jobsTotal)} jobs in all`} />
            <Stat label="New jobs" value={num(s.jobsCreated)} sub={`last ${s.days} days`} />
            <Stat label="Emails sent" value={num(s.outreachSent)} sub={`last ${s.days} days`} />
            <Stat label="Interviews booked" value={num(s.interviewsBooked)} sub={`last ${s.days} days`} />
            <Stat label="AI cost (estimate)" value={`$${(s.estimatedAiCostUsd || 0).toFixed(2)}`} sub={`${num(s.tokensSpent)} tokens`} />
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Section title="Jobs by status">
              <div className="p-4"><Bars data={s.jobsByStatus} order={JOB_STATUSES} empty="No jobs yet." /></div>
            </Section>
            <Section title={`Candidates by stage (${num(s.candidatesTotal)})`}>
              <div className="max-h-80 overflow-y-auto p-4"><Bars data={s.candidatesByStage} order={Object.keys(s.candidatesByStage)} empty="No candidates yet." /></div>
            </Section>
            <Section title="Most jobs">
              {s.topOwners.length === 0 ? (
                <Empty>No jobs yet.</Empty>
              ) : (
                <ul className="divide-y">
                  {s.topOwners.map((o) => (
                    <li key={o.userId} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      <Link to={`/users/${o.userId}`} className="min-w-0 truncate hover:underline">{o.email || o.userId}</Link>
                      <span className="shrink-0 tabular-nums text-muted-foreground">{num(o.jobs)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
        </>
      ) : null}

      <Section
        title={jobs.data ? `Jobs (${jobs.data.length})` : "Jobs"}
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <SearchInput value={q} onChange={setQ} placeholder="Title, owner or job id" />
            <Select label="Status" value={status} onChange={setStatus} options={[{ value: "All", label: "Every status" }, ...JOB_STATUSES.map((v) => ({ value: v, label: words(v) }))]} />
          </div>
        }
      >
        {jobs.error && <div className="p-4"><ErrorBox message={jobs.error} onRetry={jobs.reload} /></div>}
        {jobs.loading && !jobs.data ? (
          <Loading label="Loading jobs…" />
        ) : !jobs.data || jobs.data.length === 0 ? (
          <Empty>No job matches.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr><Th>Job</Th><Th>Owner</Th><Th>Status</Th><Th>Candidates</Th><Th>Emails</Th><Th>Interviews</Th><Th>Started</Th></tr>
              </thead>
              <tbody className="divide-y">
                {jobs.data.map((j) => (
                  <tr key={j.id} className="hover:bg-muted/30">
                    <Td>
                      <Link to={`/agent/${j.id}`} className="font-medium hover:underline">{j.title || "Untitled job"}</Link>
                      <div className="text-[11px] text-muted-foreground">{[j.market, words(j.decisionMode)].filter((x) => x && x !== "—").join(" · ")}</div>
                    </Td>
                    <Td><Link to={`/users/${j.ownerUserId}`} className="block max-w-[200px] truncate hover:underline" title={j.ownerEmail || ""}>{j.ownerEmail || j.ownerUserId}</Link></Td>
                    <Td>
                      <Pill tone={jobTone(j.status)}>{words(j.status)}</Pill>
                      {j.pauseReason && <div className="mt-1 max-w-[180px] truncate text-[11px] text-muted-foreground" title={j.pauseReason}>{j.pauseReason}</div>}
                    </Td>
                    <Td className="tabular-nums">{num(j.candidates)}</Td>
                    <Td className="whitespace-nowrap tabular-nums">{num(j.outreachSpent)} / {num(j.outreachGranted)}</Td>
                    <Td className="whitespace-nowrap tabular-nums">{num(j.interviewsSpent)} / {num(j.interviewsGranted)}</Td>
                    <Td className="whitespace-nowrap text-muted-foreground">{fmtDay(j.createdAt)}</Td>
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
