import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CountryPill, Pill, SearchInput, Section, Stat } from "@/components/admin/primitives";
import { adminApi } from "@/components/admin/api/adminApi";
import { Bars, DAYS_OPTIONS, DataTable, DayColumns, ErrorBox, fmtDate, Loading, num, Toolbar, useLoad } from "@/components/admin/kit";
import { Choices } from "@/components/admin/strip";

/** "Chrome on Windows" from a user agent; enough to tell devices apart. */
export function device(ua?: string | null) {
  if (!ua) return "—";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}

export const signInWay = (method: string) => (method === "GOOGLE" ? "Google" : method === "EMAIL_CODE" ? "Email code" : method);

/** Who signed in, when, and how. */
export function SignIns() {
  const [days, setDays] = useState("30");
  const [view, setView] = useState("list");
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  const { data, error, loading, reload } = useLoad(() => adminApi.signIns({ days: Number(days), q: term }), [days, term]);

  return (
    <>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Email or id" />
        <Choices
          label="See"
          value={view}
          onChange={setView}
          options={[
            { value: "list", label: "Who signed in" },
            { value: "days", label: "Day by day" },
            { value: "how", label: "How they sign in" },
          ]}
        />
        <Choices label="Show" value={days} onChange={setDays} options={DAYS_OPTIONS} />
      </Toolbar>

      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data ? (
        <Loading label="Loading sign-ins…" />
      ) : !data ? null : view === "list" ? (
        <Section title={data.events.length >= 1000 ? "The newest 1,000 sign-ins" : `${num(data.events.length)} ${data.events.length === 1 ? "sign-in" : "sign-ins"}`}>
          <DataTable
            rows={data.events}
            keyOf={(e, i) => `${e.at}-${e.userId}-${i}`}
            empty="No sign-ins in this period."
            what="sign-ins"
            cols={[
              {
                label: "Who",
                lead: true,
                cell: (e) => (
                  <span className="flex flex-wrap items-center gap-2">
                    <Link to={`/users/${e.userId}`} className="break-words font-semibold hover:underline">{e.email}</Link>
                    {e.firstSignIn && <Pill tone="ok">First time</Pill>}
                  </span>
                ),
              },
              { label: "When", cell: (e) => fmtDate(e.at) },
              { label: "How", cell: (e) => signInWay(e.method) },
              { label: "Device", cell: (e) => <span title={e.userAgent || ""}>{device(e.userAgent)}</span> },
              { label: "Country", cell: (e) => <CountryPill c={e.country} /> },
              { label: "IP address", tech: true, cell: (e) => <span className="font-mono text-xs">{e.ip || "—"}</span> },
            ]}
          />
        </Section>
      ) : view === "days" ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
            <Stat label="People today" value={num(data.uniqueToday)} />
            <Stat label="People this week" value={num(data.unique7d)} />
            <Stat label={`People in ${data.days} days`} value={num(data.uniqueUsers)} />
            <Stat label="Sign-ins" value={num(data.total)} />
            <Stat label="New accounts" value={num(data.newAccounts)} />
          </div>
          <Section title="Sign-ins each day">
            <div className="p-4 sm:p-5"><DayColumns byDay={data.byDay} /></div>
          </Section>
        </>
      ) : (
        <Section title="How people sign in">
          <div className="p-4 sm:p-5"><Bars data={data.byMethod} name={signInWay} empty="No sign-ins in this period." /></div>
        </Section>
      )}
    </>
  );
}
