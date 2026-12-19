import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Pill, SearchInput, Section, Stat, Td, Th } from "@/components/admin/primitives";
import { adminApi } from "@/components/admin/api/adminApi";
import { Bars, Empty, ErrorBox, fmtDate, fmtDay, Loading, num, Select, UsageBar, useLoad, words, countryName } from "@/components/admin/kit";
import { jobTone } from "./Agent";

/** One hiring job: its budget, every candidate and what the agent did. */
export function AgentJob() {
  const { id = "" } = useParams();
  const { data, error, loading, reload } = useLoad(() => adminApi.agentJob(id), [id]);
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("All");

  const candidates = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data?.candidates || []).filter(
      (c) => (stage === "All" || c.stage === stage) && (!term || `${c.name || ""} ${c.email || ""}`.toLowerCase().includes(term)),
    );
  }, [data, q, stage]);

  if (loading && !data) return <Loading label="Loading this job…" />;
  if (!data) {
    return (
      <div className="space-y-3">
        <Link to="/agent" className="text-xs text-muted-foreground hover:underline">← Hiring agent</Link>
        {error && <ErrorBox message={error} onRetry={reload} />}
      </div>
    );
  }

  const j = data.job;
  const stages = Array.from(new Set(data.candidates.map((c) => c.stage)));

  return (
    <div className="space-y-6">
      <div className="min-w-0">
        <Link to="/agent" className="text-xs text-muted-foreground hover:underline">← Hiring agent</Link>
        <h1 className="mt-1 break-words text-xl font-semibold">{j.title || "Untitled job"}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <Pill tone={jobTone(j.status)}>{words(j.status)}</Pill>
          <span className="text-muted-foreground">
            for <Link to={`/users/${j.ownerUserId}`} className="hover:underline">{j.ownerEmail || j.ownerUserId}</Link>
          </span>
          {j.market && <Pill tone="muted">{countryName(j.market)}</Pill>}
          {j.scope && <Pill tone="muted">{words(j.scope)}</Pill>}
          {j.decisionMode && <Pill tone="muted">{words(j.decisionMode)}</Pill>}
        </div>
        {(j.pauseReason || j.lastError) && (
          <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">{j.pauseReason || j.lastError}</p>
        )}
      </div>

      {error && <ErrorBox message={error} onRetry={reload} />}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Started" value={fmtDay(j.createdAt)} sub={j.completedAt ? `finished ${fmtDay(j.completedAt)}` : `updated ${fmtDay(j.updatedAt)}`} />
        <Stat label="Candidates" value={num(j.candidates)} />
        <Stat label="AI cost (estimate)" value={`$${(j.estimatedAiCostUsd || 0).toFixed(2)}`} />
        <div className="tech"><Stat label="Job id" value={<span className="break-all font-mono text-xs">{j.id}</span>} /></div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Section title="Budget used">
          <div className="space-y-4 p-4">
            <UsageBar label="Emails" used={j.outreachSpent} max={j.outreachGranted} />
            <UsageBar label="Interviews" used={j.interviewsSpent} max={j.interviewsGranted} />
            <div className="tech block"><UsageBar label="AI work (tokens)" used={j.tokensSpent} max={j.tokensGranted} /></div>
          </div>
        </Section>
        <Section title="Candidates by stage">
          <div className="p-4"><Bars data={j.candidatesByStage} order={Object.keys(j.candidatesByStage)} empty="No candidates yet." /></div>
        </Section>
      </div>

      <Section
        title={`Candidates (${candidates.length})`}
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <SearchInput value={q} onChange={setQ} placeholder="Name or email" />
            <Select label="Stage" value={stage} onChange={setStage} options={[{ value: "All", label: "Every stage" }, ...stages.map((s) => ({ value: s, label: words(s) }))]} />
          </div>
        }
      >
        {candidates.length === 0 ? (
          <Empty>No candidates.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr><Th>Candidate</Th><Th>Stage</Th><Th>Match</Th><Th>Last emailed</Th><Th>Last reply</Th></tr>
              </thead>
              <tbody className="divide-y">
                {candidates.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/30">
                    <Td>
                      <div className="font-medium">{c.name || "—"}</div>
                      <div className="max-w-[220px] truncate text-xs text-muted-foreground" title={c.email || ""}>{c.email}</div>
                    </Td>
                    <Td>
                      <div className="text-xs font-medium">{words(c.stage)}</div>
                      {(c.stageReason || c.disqualificationReason) && (
                        <div className="max-w-[260px] text-xs text-muted-foreground">{c.disqualificationReason ? words(c.disqualificationReason) : c.stageReason}</div>
                      )}
                    </Td>
                    <Td className="tabular-nums">{c.matchScore != null ? `${Math.round(c.matchScore)} / 100` : "—"}</Td>
                    <Td className="whitespace-nowrap text-muted-foreground">{fmtDate(c.lastContactedAt)}</Td>
                    <Td className="whitespace-nowrap text-muted-foreground">{fmtDate(c.lastInboundAt)}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="What the agent did" action={<span className="text-xs text-muted-foreground">last 100 actions</span>}>
        {data.activity.length === 0 ? (
          <Empty>Nothing yet.</Empty>
        ) : (
          <ul className="max-h-[28rem] divide-y overflow-y-auto">
            {data.activity.map((a, i) => (
              <li key={i} className="px-4 py-2.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{words(a.action)}{a.outcome ? <span className="font-normal text-muted-foreground"> · {words(a.outcome)}</span> : null}</span>
                  <span className="text-xs text-muted-foreground">{fmtDate(a.at)}</span>
                </div>
                {(a.summary || a.denialCode) && <p className="mt-0.5 break-words text-xs text-muted-foreground">{a.summary || words(a.denialCode)}</p>}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
