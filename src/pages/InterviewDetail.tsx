import { Link, useParams } from "react-router-dom";
import { ChevronLeft, Mic } from "lucide-react";
import { Fact, Pill, Section, Stat } from "@/components/admin/primitives";
import { adminApi, type InterviewDetailView, type InterviewRow } from "@/components/admin/api/adminApi";
import { compact, DataTable, Empty, ErrorBox, fmtDate, Loading, num, usd, useLoad, words } from "@/components/admin/kit";
import { PageFrame, useTab } from "@/components/admin/page";
import { INTERVIEW_PARTS } from "@/components/admin/pages";
import { bookedByName, creditNum, howLong, STATE_NAME, STATE_TONE } from "./Interviews";

/** One AI interview: when it was taken, how it went, and what it used. Not what was said: that is the recruiter's. */
export function InterviewDetail() {
  const { id = "" } = useParams();
  const [tab, setTab] = useTab(INTERVIEW_PARTS.map((p) => p.id));
  const { data, error, loading, reload } = useLoad(() => adminApi.interview(id), [id]);

  if (loading && !data) return <Loading label="Loading this interview…" />;
  if (!data) {
    return (
      <div className="space-y-3">
        <Link to="/interviews" className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:underline"><ChevronLeft className="h-4 w-4" aria-hidden /> Interviews</Link>
        {error && <ErrorBox message={error} onRetry={reload} />}
      </div>
    );
  }

  const r = data.row;
  return (
    <PageFrame
      icon={Mic}
      back={{ to: "/interviews", label: "Interviews" }}
      title={r.candidateName || r.candidateEmail || "No name"}
      meta={
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
            <Pill tone={STATE_TONE[r.state]}>{STATE_NAME[r.state]}</Pill>
            <span className="px-hero__soft min-w-0 break-words">{[r.role, r.company].filter(Boolean).join(", ") || "No job title"}</span>
            {r.ownerUserId && (
              <span className="px-hero__soft break-all">booked for <Link to={`/users/${r.ownerUserId}`} className="font-semibold hover:underline">{r.ownerEmail || "a deleted account"}</Link></span>
            )}
          </div>
          <p className="tech px-hero__soft mt-1.5 text-xs">Interview id: <span className="break-all font-mono">{r.id}</span></p>
        </>
      }
      stats={[
        { label: "Result", value: r.verdict ? (r.verdict === "PASS" ? "Passed" : "Not passed") : r.state === "WAITING" || r.state === "RUNNING" ? "Not yet" : "None", sub: r.score != null ? `${r.score} of 100` : undefined },
        { label: "Time", value: howLong(r.seconds), sub: r.maxMinutes ? `of ${num(r.maxMinutes)} min at most` : undefined },
        { label: "AI tokens", value: r.use ? compact(r.use.tokensIn + r.use.tokensOut) : "—", sub: r.use ? `${num(r.use.calls)} AI requests` : undefined },
        { label: "Our cost", value: r.use ? usd(r.use.costUsd) : "—", sub: r.use ? "an estimate" : undefined },
      ]}
      parts={INTERVIEW_PARTS}
      tab={tab}
      onTab={setTab}
    >
      {error && <ErrorBox message={error} onRetry={reload} />}
      {tab === "about" ? <About d={data} /> : <UsedPart r={r} />}
    </PageFrame>
  );
}

function About({ d }: { d: InterviewDetailView }) {
  const r = d.row;
  const took = r.startedAt != null;
  return (
    <>
      <Section title="When">
        <dl className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
          <Fact k="Booked" v={fmtDate(r.bookedAt)} />
          <Fact
            k="Booked by"
            v={
              <>
                {bookedByName(r.bookedBy)}
                {r.jobId && <>, for <Link to={`/agent/${r.jobId}`} className="hover:underline">{d.jobTitle || "its hiring job"}</Link></>}
              </>
            }
          />
          <Fact k="Link works" v={r.opensAt || r.closesAt ? `${fmtDate(r.opensAt)} to ${fmtDate(r.closesAt)}` : "Not known"} />
          <Fact k="Started" v={took ? fmtDate(r.startedAt) : "Not started"} />
          <Fact k="Finished" v={r.endedAt ? fmtDate(r.endedAt) : r.state === "RUNNING" ? "Still running" : "—"} />
          <Fact k="Kind" v={[r.round && words(r.round), r.level && words(r.level)].filter(Boolean).join(", ") || "—"} />
        </dl>
      </Section>
      <Section title="How it went" sub="What was said is only for the recruiter, so it isn't shown here.">
        {took ? (
          <dl className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
            <Fact k="Questions asked" v={r.maxQuestions ? `${num(r.questionsAsked)} of ${num(r.maxQuestions)}` : num(r.questionsAsked)} />
            <Fact k="Answers given" v={num(d.answers)} />
            <Fact k="Taken on" v={d.onPhone ? "A phone" : "A computer or tablet"} />
            <Fact k="Left the interview page" v={times(d.leftThePage)} />
            <Fact k="Connection came back" v={times(d.reconnects)} />
            <Fact k="Link opened on another device" v={times(d.tookOver)} />
          </dl>
        ) : (
          <Empty>{r.state === "NOT_TAKEN" ? "Nobody took this interview." : "The candidate hasn't started yet."}</Empty>
        )}
      </Section>
    </>
  );
}

const times = (n: number) => (n === 0 ? "Never" : n === 1 ? "Once" : `${num(n)} times`);

function UsedPart({ r }: { r: InterviewRow }) {
  const c = r.credits;
  const u = r.use;
  return (
    <>
      <Section title="Credits" sub="Held when it was booked. What it didn't need goes back.">
        {c ? (
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-3 sm:p-5">
            <Stat label="Held" value={creditNum(c.held)} />
            <Stat label="Used" value={c.settled ? creditNum(c.used) : "Not yet"} sub={c.settled ? undefined : "counted when it ends"} />
            <Stat label="Given back" value={creditNum(c.back)} />
          </div>
        ) : (
          <Empty>No credits were taken for this one.</Empty>
        )}
      </Section>
      <Section title="AI and voice" sub="Costs are estimates at the prices we pay. Recruiters never see this.">
        {u ? (
          <DataTable
            rows={[
              { what: "Asking the questions", used: `${num(u.talkCalls)} requests`, read: u.talkIn, wrote: u.talkOut, cost: null as number | null },
              { what: "Marking the answers", used: `${num(u.gradeCalls)} requests`, read: u.gradeIn, wrote: u.gradeOut, cost: null },
              { what: "All AI", used: `${num(u.calls)} requests`, read: u.tokensIn, wrote: u.tokensOut, cost: u.aiUsd },
              { what: "Voice", used: `${num(u.spokenChars)} letters spoken, ${howLong(u.listenedSeconds)} listened`, read: null, wrote: null, cost: u.voiceUsd },
              { what: "Total", used: "", read: null, wrote: null, cost: u.costUsd },
            ]}
            keyOf={(x) => x.what}
            cols={[
              { label: "What", lead: true, cell: (x) => <span className="font-semibold">{x.what}</span> },
              { label: "How much", cell: (x) => x.used || "—" },
              { label: "Tokens read", right: true, cell: (x) => (x.read == null ? "—" : num(x.read)) },
              { label: "Tokens written", right: true, cell: (x) => (x.wrote == null ? "—" : num(x.wrote)) },
              { label: "Our cost", right: true, cell: (x) => (x.cost == null ? <span className="text-xs text-muted-foreground">in All AI</span> : <span className="font-medium">{usd(x.cost)}</span>) },
            ]}
          />
        ) : (
          <Empty>{r.startedAt ? "Not counted. This is recorded from the new version on; older interviews don't have it." : "Nothing used: it hasn't been taken."}</Empty>
        )}
      </Section>
    </>
  );
}
