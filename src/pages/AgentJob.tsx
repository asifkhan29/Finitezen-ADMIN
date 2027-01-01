import { didName, roleWords, wentName } from "@/components/admin/plainNames";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Briefcase, ChevronLeft, TriangleAlert } from "lucide-react";
import { Pill, SearchInput, Section } from "@/components/admin/primitives";
import { adminApi, type JobDetail } from "@/components/admin/api/adminApi";
import { Bars, DataTable, Empty, ErrorBox, fmtDate, fmtDay, jobStatusName, Loading, num, Toolbar, UsageBar, useLoad, words, countryName } from "@/components/admin/kit";
import { PageFrame, useTab } from "@/components/admin/page";
import { JOB_PARTS } from "@/components/admin/pages";
import { Choices } from "@/components/admin/strip";
import { jobTone } from "./Agent";

/** One hiring job: how far it got, every candidate, and what the agent did. */
export function AgentJob() {
  const { id = "" } = useParams();
  const [tab, setTab] = useTab(JOB_PARTS.map((p) => p.id));
  const { data, error, loading, reload } = useLoad(() => adminApi.agentJob(id), [id]);

  if (loading && !data) return <Loading label="Loading this job…" />;
  if (!data) {
    return (
      <div className="space-y-3">
        <Link to="/agent" className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:underline"><ChevronLeft className="h-4 w-4" aria-hidden /> Hiring agent</Link>
        {error && <ErrorBox message={error} onRetry={reload} />}
      </div>
    );
  }

  const j = data.job;
  return (
    <PageFrame
      icon={Briefcase}
      back={{ to: "/agent", label: "Hiring agent" }}
      title={j.title || "Untitled job"}
      meta={
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
            <Pill tone={jobTone(j.status)}>{jobStatusName(j.status)}</Pill>
            <span className="px-hero__soft break-all">for <Link to={`/users/${j.ownerUserId}`} className="font-semibold hover:underline">{j.ownerEmail || j.ownerUserId}</Link></span>
            <span className="px-hero__soft text-xs">{[countryName(j.market), j.scope && roleWords(j.scope), j.decisionMode && roleWords(j.decisionMode)].filter(Boolean).join(" · ")}</span>
          </div>
          <p className="tech px-hero__soft mt-1.5 text-xs">Job id: <span className="break-all font-mono">{j.id}</span></p>
        </>
      }
      stats={[
        { label: "Started", value: fmtDay(j.createdAt), sub: j.completedAt ? `finished ${fmtDay(j.completedAt)}` : `last change ${fmtDay(j.updatedAt)}` },
        { label: "Candidates", value: num(j.candidates) },
        { label: "Emails sent", value: num(j.outreachSpent), sub: j.paidInCredits ? "paid from their credits" : `of ${num(j.outreachGranted)} allowed` },
        { label: "AI cost", value: `$${(j.estimatedAiCostUsd || 0).toFixed(2)}`, sub: "an estimate" },
      ]}
      parts={JOB_PARTS}
      marks={{ candidates: { n: data.candidates.length } }}
      tab={tab}
      onTab={setTab}
    >
      {error && <ErrorBox message={error} onRetry={reload} />}

      {tab === "progress" && (
        <>
          {(j.pauseReason || j.lastError) && (
            <p className="flex items-start gap-2.5 px-note px-4 py-3 text-sm">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> <span className="min-w-0 break-words">{j.pauseReason || j.lastError}</span>
            </p>
          )}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Section title="How far candidates got">
              <div className="p-4 sm:p-5"><Bars data={j.candidatesByStage} order={Object.keys(j.candidatesByStage)} empty="No candidates yet." /></div>
            </Section>
            <Section title="How much is used">
              {j.paidInCredits ? (
                <div className="p-4 sm:p-5">
                  <dl className="space-y-3 text-sm">
                    <Used label="Emails sent" value={num(j.outreachSpent)} />
                    <Used label="Interviews booked" value={num(j.interviewsSpent)} />
                    <div className="tech"><Used label="AI work (tokens)" value={num(j.tokensSpent)} /></div>
                  </dl>
                  <p className="mt-4 text-[13px] text-muted-foreground">No fixed number: each one is paid from the owner&apos;s credits, and the job pauses when they run out.</p>
                </div>
              ) : (
                <div className="space-y-5 p-4 sm:p-5">
                  <UsageBar label="Emails" used={j.outreachSpent} max={j.outreachGranted} />
                  <UsageBar label="Interviews" used={j.interviewsSpent} max={j.interviewsGranted} />
                  <div className="tech"><UsageBar label="AI work (tokens)" used={j.tokensSpent} max={j.tokensGranted} /></div>
                </div>
              )}
            </Section>
          </div>
        </>
      )}

      {tab === "candidates" && <Candidates all={data.candidates} />}

      {tab === "log" && (
        <Section title="What the agent did" sub="The last 100 things, newest first.">
          {data.activity.length === 0 ? (
            <Empty>Nothing yet.</Empty>
          ) : (
            <ul className="divide-y">
              {data.activity.map((a, i) => (
                <li key={i} className="px-4 py-3 text-sm sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5">
                    <span className="font-semibold">{didName(a.action)}{wentName(a.outcome) ? <span className="font-normal text-muted-foreground">, {wentName(a.outcome)}</span> : null}</span>
                    <span className="text-xs text-muted-foreground">{fmtDate(a.at)}</span>
                  </div>
                  {(a.summary || a.denialCode) && <p className="mt-0.5 break-words text-[13px] text-muted-foreground">{a.summary || didName(a.denialCode)}</p>}
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
    </PageFrame>
  );
}

function Used({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function Candidates({ all }: { all: JobDetail["candidates"] }) {
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("All");
  const found = useMemo(() => {
    const term = q.trim().toLowerCase();
    return all.filter((c) => !term || `${c.name || ""} ${c.email || ""}`.toLowerCase().includes(term));
  }, [all, q]);
  const rows = found.filter((c) => stage === "All" || c.stage === stage);
  const stages = Array.from(new Set(all.map((c) => c.stage)));
  return (
    <>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Name or email" />
        <Choices
          label="Show"
          value={stage}
          onChange={setStage}
          options={[{ value: "All", label: "Everyone", n: found.length }, ...stages.map((s) => ({ value: s, label: roleWords(s), n: found.filter((c) => c.stage === s).length }))]}
        />
      </Toolbar>
      <Section title={`${num(rows.length)} ${rows.length === 1 ? "candidate" : "candidates"}`}>
        <DataTable
          rows={rows}
          keyOf={(c) => c.id}
          empty={all.length ? "No one matches. Try another choice, or clear the search." : "No candidates yet."}
          what="candidates"
          cols={[
            {
              label: "Candidate",
              lead: true,
              cell: (c) => (
                <>
                  <div className="break-words font-semibold">{c.name || "—"}</div>
                  <div className="break-words text-xs text-muted-foreground">{c.email}</div>
                </>
              ),
            },
            {
              label: "Step",
              cell: (c) => (
                <>
                  <div>{roleWords(c.stage)}</div>
                  {(c.stageReason || c.disqualificationReason) && (
                    <div className="max-w-[18rem] text-xs text-muted-foreground">{c.disqualificationReason ? roleWords(c.disqualificationReason) : c.stageReason}</div>
                  )}
                </>
              ),
            },
            { label: "Match", right: true, cell: (c) => (c.matchScore != null ? `${Math.round(c.matchScore)} of 100` : "—") },
            { label: "Last emailed", cell: (c) => fmtDate(c.lastContactedAt) },
            { label: "Last reply", cell: (c) => fmtDate(c.lastInboundAt) },
          ]}
        />
      </Section>
    </>
  );
}
