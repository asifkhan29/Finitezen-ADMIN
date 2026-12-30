import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Pill, Section } from "@/components/admin/primitives";
import { Btn, Empty, ErrorBox, Loading, Toolbar, useLoad } from "@/components/admin/kit";
import { adminOnboardingApi } from "@/components/admin/api/adminOnboardingService";
import { Choices } from "@/components/admin/strip";

/**
 * WHAT RECRUITERS TOLD US: the industries they hire for and what's hard about
 * hiring for them without AI, from the welcome pop-up that gives the bonus
 * credits. Newest first; press an industry to see only its answers.
 */
export function HiringNeeds() {
  const [industry, setIndustry] = useState("");
  const [page, setPage] = useState(0);
  const { data, error, loading, reload } = useLoad(() => adminOnboardingApi.list(industry || null, page), [industry, page]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  if (loading && !data) return <Loading label="Loading the answers…" />;
  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return null;

  return (
    <>
      <Toolbar>
        <Choices
          label="Industry"
          value={industry}
          onChange={(v) => {
            setIndustry(v);
            setPage(0);
          }}
          options={[{ value: "", label: "All" }, ...data.industries.map((i) => ({ value: i.key, label: i.label, n: i.people }))]}
        />
      </Toolbar>
      {error && <ErrorBox message={error} onRetry={reload} />}

      <div className={`space-y-4 transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading}>
        {(data.heardFrom ?? []).some((h) => h.people > 0) && (
          <Section title="How they heard about FiniteZen">
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              {[...(data.heardFrom ?? [])].filter((h) => h.people > 0).sort((a, b) => b.people - a.people).map((h) => (
                <li key={h.key}>
                  {h.label} <span className="font-semibold tabular-nums">{h.people}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}
        {data.answers.length === 0 ? (
          <Section title="Answers"><Empty>No answers here yet.</Empty></Section>
        ) : (
          <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {data.answers.map((a) => (
              <li key={a.userId} className="px-card flex flex-col gap-3 p-4 sm:p-5">
                <div className="flex flex-wrap gap-1.5">
                  {a.industries.map((i) => <Pill key={i} tone="info">{i}</Pill>)}
                </div>
                <p className="flex-grow whitespace-pre-wrap break-words text-[15px] leading-relaxed">{a.hiringProblems}</p>
                <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
                  <Link to={`/users/${a.userId}`} className="text-sm font-semibold text-primary hover:underline">
                    {a.name || a.email || "Open their account"}
                  </Link>
                  <span>{[a.role, a.company, a.hiringCountries && `hires for ${a.hiringCountries}`, a.heardFrom && `heard from: ${a.heardFrom}`].filter(Boolean).join(" · ")}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-center gap-3 text-sm">
            <Btn disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" aria-hidden /> Newer</Btn>
            <span className="tabular-nums text-muted-foreground">Page {page + 1} of {pages}</span>
            <Btn disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Older <ChevronRight className="h-4 w-4" aria-hidden /></Btn>
          </div>
        )}
      </div>
    </>
  );
}
