import { useEffect, useMemo, useState } from "react";
import { CountryFilter, CountryPill, Pill, SearchInput, Section, Stat, Td, Th } from "@/components/admin/primitives";
import { Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { adminNylasApi,  NylasMonitorResponse } from "@/components/admin/api/adminNylasService";
import type { Country } from "@/mock/data";

const formatDate = (isoString: string | null) => {
  if (!isoString) return "Unknown";
  return new Date(isoString).toLocaleString('en-US', { 
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' 
  });
};

export function NylasMonitor() {
  const [q, setQ] = useState("");
  const [country, setCountry] = useState<Country | "All">("All");
  
  const [data, setData] = useState<NylasMonitorResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const payload = await adminNylasApi.getMonitorData();
        setData(payload);
      } catch (error) {
        setFailed(error instanceof Error ? error.message : "Mailboxes couldn't be loaded.");
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, []);

  const filtered = useMemo(() => {
    if (!data) return [];
    const term = q.toLowerCase();
    const working = (st: string) => (st === "Active" ? 1 : 0);
    return [...data.grants].sort((a, b) => working(a.status) - working(b.status)).filter((g) => {
      const c = (g.country || "US") as Country;
      return (
        (country === "All" || c === country) &&
        (g.mailbox.toLowerCase().includes(term) || g.hrId.toLowerCase().includes(term) || g.ownerEmail.toLowerCase().includes(term))
      );
    });
  }, [data, q, country]);

  if (isLoading) {
    return (
      <div className="h-[60vh] flex flex-col items-center justify-center text-muted-foreground gap-3">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <span className="text-sm">Loading mailboxes…</span>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-in fade-in duration-700">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold">Mailboxes</h1>
          <p className="text-sm text-muted-foreground">Mailboxes that stopped working are listed first. The person has to reconnect them in the app.</p>
          {failed && <p className="mt-1 text-sm text-red-600 dark:text-red-400">{failed}</p>}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <SearchInput value={q} onChange={setQ} placeholder="Search by mailbox or email" />
          <CountryFilter value={country} onChange={setCountry} />
        </div>
      </div>

      {/* Grid updated to 3 columns instead of 4 since volume was removed */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Stat label="Connected mailboxes" value={data?.totalGrants || 0} />
        <Stat label="Working" value={data?.activeGrants || 0} />
        <Stat label="Stopped working" value={data?.revokedGrants || 0} sub="need reconnecting" />
      </div>

      <Section title={`Connected mailboxes (${filtered.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground bg-muted/40">
              <tr>
                <Th className="tech">Nylas id</Th>
                <Th>Person</Th>
                <Th>Mailbox</Th>
                <Th>Country</Th>
                <Th>Status</Th>
                <Th>Last checked</Th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map((g) => (
                <tr key={g.grantId} className="hover:bg-muted/10 transition-colors">
                  <Td className="tech font-mono text-xs text-muted-foreground">{g.grantId}</Td>
                  <Td>
                    <Link to={`/users/${g.hrId}`} className="block max-w-[220px] truncate font-medium hover:underline" title={g.ownerEmail}>
                      {g.ownerEmail || "—"}
                    </Link>
                    <div className="tech mt-0.5 font-mono text-xs text-muted-foreground">{g.hrId}</div>
                  </Td>
                  <Td>{g.mailbox}</Td>
                  <Td><CountryPill c={(g.country as Country) || "US"} /></Td>
                  <Td>
                    <Pill tone={g.status === "Active" ? "ok" : "bad"}>{g.status === "Active" ? "Working" : "Needs reconnecting"}</Pill>
                    {g.status !== "Active" && <div className="tech mt-0.5 text-xs text-muted-foreground">{g.status}</div>}
                  </Td>
                  <Td className="tabular-nums text-muted-foreground">{formatDate(g.lastSync)}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}