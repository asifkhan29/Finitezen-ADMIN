import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { countryChoices, CountryPill, Pill, SearchInput, Section } from "@/components/admin/primitives";
import { type Col, DataTable, ErrorBox, fmtDate, Loading, num, Toolbar, useLoad } from "@/components/admin/kit";
import { adminActivityApi, type EmailLogDto, type ResumeLogDto } from "@/components/admin/api/adminActivityService";
import { adminNylasApi, type NylasGrantDto } from "@/components/admin/api/adminNylasService";
import { Page } from "@/components/admin/page";
import { PAGES } from "@/components/admin/pages";
import { Choices } from "@/components/admin/strip";

/** CVs saved, emails sent, and the mailboxes people connected, on every account. */
export function Activity() {
  return <Page page={PAGES.activity} show={{ cvs: <Cvs />, emails: <Emails />, mailboxes: <Mailboxes /> }} />;
}

/** The three lists work the same way: a search, a strip of countries, and the rows. */
function CountryList<T extends { country: string }>({
  rows,
  cols,
  keyOf,
  text,
  search,
  empty,
  what,
  children,
}: {
  rows: T[];
  cols: Col<T>[];
  keyOf: (row: T, i: number) => string;
  /** What the search looks through. */
  text: (row: T) => string;
  search: string;
  empty: string;
  what: [one: string, many: string];
  /** More strips, above the countries. */
  children?: React.ReactNode;
}) {
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("");
  const term = q.trim().toLowerCase();
  const found = useMemo(() => rows.filter((r) => !term || text(r).toLowerCase().includes(term)), [rows, term, text]);
  const countries = countryChoices(found.map((r) => r.country));
  // A search can leave the chosen country with nothing: it stays on the strip, saying 0.
  if (country && !countries.some((c) => c.value === country)) {
    countries.push({ ...countryChoices([country])[1], n: 0 });
  }
  const shown = found.filter((r) => !country || r.country === country);
  return (
    <>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder={search} />
        {children}
        <Choices label="Country" value={country} onChange={setCountry} options={countries} />
      </Toolbar>
      <Section title={`${num(shown.length)} ${shown.length === 1 ? what[0] : what[1]}`}>
        <DataTable rows={shown} cols={cols} keyOf={keyOf} empty={term || country ? "Nothing matches. Try another choice, or clear the search." : empty} what={what[1]} />
      </Section>
    </>
  );
}

const cvText = (r: ResumeLogDto) => `${r.file || ""} ${r.by || ""} ${r.method || ""}`;
const emailText = (e: EmailLogDto) => `${e.hrEmail || ""} ${e.from || ""} ${e.to || ""} ${e.status || ""}`;
const mailboxText = (g: NylasGrantDto) => `${g.mailbox} ${g.ownerEmail} ${g.hrId}`;

function Cvs() {
  const { data, error, loading, reload } = useLoad(() => adminActivityApi.getResumeLogs());
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !data) return <Loading label="Loading CVs…" />;
  return (
    <CountryList
      rows={data}
      keyOf={(r, i) => `${r.ts}-${i}`}
      text={cvText}
      search="File or person"
      empty="No CVs saved yet."
      what={["CV", "CVs"]}
      cols={[
        { label: "File", lead: true, cell: (r) => <span className="block max-w-[26rem] break-words font-semibold">{r.file || "—"}</span> },
        { label: "Saved by", cell: (r) => <span className="break-words">{r.by || "—"}</span> },
        { label: "How", cell: (r) => <Pill tone={r.method === "Bulk Upload" ? "info" : "muted"}>{r.method === "Bulk Upload" ? "Uploaded" : r.method || "Email"}</Pill> },
        { label: "Country", cell: (r) => <CountryPill c={r.country} /> },
        { label: "When", cell: (r) => fmtDate(r.ts) },
      ]}
    />
  );
}

function Emails() {
  const { data, error, loading, reload } = useLoad(() => adminActivityApi.getEmailLogs());
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !data) return <Loading label="Loading emails…" />;
  return (
    <CountryList
      rows={data}
      keyOf={(e, i) => `${e.ts}-${i}`}
      text={emailText}
      search="Who sent it, or who got it"
      empty="No emails sent yet."
      what={["email", "emails"]}
      cols={[
        { label: "To", lead: true, cell: (e) => <span className="break-words font-semibold">{e.to || "—"}</span> },
        { label: "Sent by", cell: (e) => <span className="break-words" title={e.from ? `From ${e.from}` : undefined}>{e.hrEmail || "—"}</span> },
        { label: "Status", cell: (e) => <Pill tone={e.status === "Delivered" ? "ok" : e.status === "Bounced" ? "bad" : "info"}>{e.status || "Unknown"}</Pill> },
        { label: "Country", cell: (e) => <CountryPill c={e.country} /> },
        { label: "When", cell: (e) => fmtDate(e.ts) },
      ]}
    />
  );
}

const works = (g: NylasGrantDto) => g.status === "Active";

function Mailboxes() {
  const [show, setShow] = useState("all");
  const { data, error, loading, reload } = useLoad(() => adminNylasApi.getMonitorData());
  const rows = useMemo(() => {
    // The ones that stopped working come first.
    const all = [...(data?.grants || [])].sort((a, b) => Number(works(a)) - Number(works(b)));
    return show === "all" ? all : all.filter((g) => works(g) === (show === "working"));
  }, [data, show]);
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !data) return <Loading label="Loading mailboxes…" />;
  return (
    <CountryList
      rows={rows}
      keyOf={(g) => g.grantId}
      text={mailboxText}
      search="Mailbox or person"
      empty={show === "broken" ? "Every mailbox is working." : "No mailboxes connected yet."}
      what={["mailbox", "mailboxes"]}
      cols={[
        { label: "Mailbox", lead: true, cell: (g) => <span className="break-words font-semibold">{g.mailbox}</span> },
        {
          label: "Person",
          cell: (g) => (
            <>
              <Link to={`/users/${g.hrId}`} className="break-words hover:underline">{g.ownerEmail || "—"}</Link>
              <div className="tech font-mono text-xs text-muted-foreground">{g.hrId}</div>
            </>
          ),
        },
        {
          label: "Status",
          cell: (g) => (
            <>
              <Pill tone={works(g) ? "ok" : "bad"}>{works(g) ? "Working" : "Needs reconnecting"}</Pill>
              {!works(g) && <div className="tech mt-0.5 text-xs text-muted-foreground">{g.status}</div>}
            </>
          ),
        },
        { label: "Country", cell: (g) => <CountryPill c={g.country} /> },
        { label: "Last checked", cell: (g) => (g.lastSync ? fmtDate(g.lastSync) : "Unknown") },
        { label: "Nylas id", tech: true, cell: (g) => <span className="break-words font-mono text-xs">{g.grantId}</span> },
      ]}
    >
      <Choices
        label="Show"
        value={show}
        onChange={setShow}
        options={[
          { value: "all", label: "All", n: data.totalGrants },
          { value: "broken", label: "Stopped working", n: data.revokedGrants, alert: data.revokedGrants > 0 },
          { value: "working", label: "Working", n: data.activeGrants },
        ]}
      />
    </CountryList>
  );
}
