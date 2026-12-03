import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CountryPill, SearchInput, Section, Stat, Td, Th } from "@/components/admin/primitives";
import { adminApi } from "@/components/admin/api/adminApi";
import { Bars, DAYS_OPTIONS, DayColumns, Empty, ErrorBox, fmtDate, Loading, num, PageTitle, Select, useLoad } from "@/components/admin/kit";

/** "Chrome on Windows" from a user agent; enough to tell devices apart. */
function device(ua?: string | null) {
  if (!ua) return "—";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}

/** Who signed in, when, and how. */
export function SignIns() {
  const [days, setDays] = useState("30");
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  const { data, error, loading, reload } = useLoad(() => adminApi.signIns({ days: Number(days), q: term }), [days, term]);

  return (
    <div className="space-y-4">
      <PageTitle title="Sign-ins" sub="Every sign-in, newest first. Kept for 180 days.">
        <SearchInput value={q} onChange={setQ} placeholder="Email or id" />
        <Select label="Period" value={days} onChange={setDays} options={DAYS_OPTIONS} />
      </PageTitle>

      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data ? (
        <Loading label="Loading sign-ins…" />
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Stat label="People today" value={num(data.uniqueToday)} />
            <Stat label="People this week" value={num(data.unique7d)} />
            <Stat label={`People, ${data.days} days`} value={num(data.uniqueUsers)} />
            <Stat label="Sign-ins" value={num(data.total)} />
            <Stat label="New accounts" value={num(data.newAccounts)} sub="first sign-in" />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Section title="Sign-ins per day">
                <div className="p-4"><DayColumns byDay={data.byDay} /></div>
              </Section>
            </div>
            <Section title="How they sign in">
              <div className="p-4">
                <Bars data={Object.fromEntries(Object.entries(data.byMethod).map(([k, v]) => [k === "GOOGLE" ? "Google" : k === "EMAIL_CODE" ? "Email code" : k, v]))} />
              </div>
            </Section>
          </div>

          <Section title={`Sign-ins (${data.events.length}${data.events.length >= 1000 ? ", newest 1,000" : ""})`}>
            {data.events.length === 0 ? (
              <Empty>No sign-ins in this period.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                    <tr><Th>When</Th><Th>Who</Th><Th>How</Th><Th>Device</Th><Th>From</Th></tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.events.map((e, i) => (
                      <tr key={i} className="hover:bg-muted/30">
                        <Td className="whitespace-nowrap tabular-nums">{fmtDate(e.at)}</Td>
                        <Td>
                          <Link to={`/users/${e.userId}`} className="block max-w-[240px] truncate font-medium hover:underline" title={e.email}>{e.email}</Link>
                          {e.firstSignIn && <span className="text-[11px] text-emerald-600 dark:text-emerald-400">First sign-in</span>}
                        </Td>
                        <Td className="whitespace-nowrap">{e.method === "GOOGLE" ? "Google" : "Email code"}</Td>
                        <Td className="whitespace-nowrap text-muted-foreground" title={e.userAgent || ""}>{device(e.userAgent)}</Td>
                        <Td className="whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            {e.country && <CountryPill c={e.country} />}
                            <span className="font-mono text-[11px] text-muted-foreground">{e.ip || ""}</span>
                          </div>
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        </>
      ) : null}
    </div>
  );
}
