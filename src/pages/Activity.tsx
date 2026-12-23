import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { countryChoices, CountryPill, Pill, SearchInput, Section } from "@/components/admin/primitives";
import { Btn, type Col, Confirm, DataTable, ErrorBox, fmtDate, fmtDay, Loading, num, Toolbar, useLoad, useToast } from "@/components/admin/kit";
import { adminActivityApi, type EmailLogDto, type ResumeLogDto } from "@/components/admin/api/adminActivityService";
import { adminNylasApi, type NylasGrantDto } from "@/components/admin/api/adminNylasService";
import { Page } from "@/components/admin/page";
import { PAGES } from "@/components/admin/pages";
import { Choices } from "@/components/admin/strip";
import { LightMail } from "./LightMail";

/** CVs saved, emails sent, the mailboxes people connected on every account, and the light mailbox's setup. */
export function Activity() {
  return <Page page={PAGES.activity} show={{ cvs: <Cvs />, emails: <Emails />, mailboxes: <Mailboxes />, light: <LightMail /> }} />;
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

/** How a mailbox is doing, in plain words. */
const STATE: Record<NylasGrantDto["status"], { say: string; tone: "ok" | "muted" | "warn" }> = {
  Active: { say: "Working", tone: "ok" },
  "Receives only": { say: "Gets CVs, doesn't send", tone: "ok" },
  Paused: { say: "Paused by them", tone: "muted" },
  "Plan ended": { say: "Plan ended", tone: "warn" },
};

const SHOW: { value: string; label: string; fits: (g: NylasGrantDto) => boolean }[] = [
  { value: "all", label: "All", fits: () => true },
  { value: "full", label: "Full", fits: (g) => g.kind === "FULL" },
  { value: "light", label: "Light", fits: (g) => g.kind === "LIGHT" },
  { value: "billed", label: "We pay for", fits: (g) => g.billed },
  { value: "ended", label: "Plan ended", fits: (g) => g.status === "Plan ended" },
];

function Mailboxes() {
  const [show, setShow] = useState("all");
  const [removing, setRemoving] = useState<NylasGrantDto | null>(null);
  const { data, error, loading, reload } = useLoad(() => adminNylasApi.getMonitorData());
  const toast = useToast();
  const all = useMemo(() => data?.grants || [], [data]);
  const rows = useMemo(() => all.filter(SHOW.find((s) => s.value === show)!.fits), [all, show]);
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading && !data) return <Loading label="Loading mailboxes…" />;
  return (
    <>
      <CountryList
        rows={rows}
        keyOf={(g) => g.id}
        text={mailboxText}
        search="Mailbox or person"
        empty={show === "all" ? "No mailboxes connected yet." : "No mailbox is like that now."}
        what={["mailbox", "mailboxes"]}
        cols={[
          {
            label: "Mailbox",
            lead: true,
            cell: (g) => (
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {/* No "×" drawn for the x in an address like name-7x9. */}
                <span className="break-words font-semibold" style={{ fontFeatureSettings: '"calt" 0' }}>{g.mailbox}</span>
                <Pill tone={g.kind === "FULL" ? "info" : "muted"}>{g.kind === "FULL" ? "Full" : "Light"}</Pill>
              </span>
            ),
          },
          {
            label: "Person",
            cell: (g) => (
              <>
                <Link to={`/users/${g.hrId}`} className="break-words hover:underline">{g.ownerEmail || "—"}</Link>
                <div className="tech font-mono text-xs text-muted-foreground">{g.hrId}</div>
              </>
            ),
          },
          { label: "Status", cell: (g) => <Pill tone={STATE[g.status]?.tone ?? "muted"}>{STATE[g.status]?.say ?? g.status}</Pill> },
          { label: "Country", cell: (g) => <CountryPill c={g.country} /> },
          { label: "Connected", cell: (g) => <span className="whitespace-nowrap">{g.lastSync ? fmtDay(g.lastSync) : "Unknown"}</span> },
          { label: "Nylas id", tech: true, cell: (g) => <span className="break-words font-mono text-xs">{g.grantId || "—"}</span> },
          {
            label: "Remove",
            right: true,
            cell: (g) =>
              g.kind === "FULL" ? (
                <Btn onClick={() => setRemoving(g)} aria-label={`Remove ${g.mailbox}`}>Remove</Btn>
              ) : (
                <span className="text-xs text-muted-foreground">Free</span>
              ),
          },
        ]}
      >
        <Choices label="Show" value={show} onChange={setShow} options={SHOW.map((s) => ({ value: s.value, label: s.label, n: all.filter(s.fits).length }))} />
      </CountryList>
      {removing && (
        <Confirm
          title={`Remove ${removing.mailbox}?`}
          confirmLabel="Remove it"
          danger
          body={
            <div className="space-y-2">
              <p>
                It is disconnected {removing.billed ? "at Nylas and " : ""}from {removing.ownerEmail}&apos;s account, and we stop reading it. Their CVs and
                conversations stay.
              </p>
              {removing.billed && (
                <p>
                  Nylas still bills this month for it. If they connect another one, or this one again, this month is billed for
                  that one too.
                </p>
              )}
            </div>
          }
          onConfirm={() =>
            adminNylasApi.remove(removing.id).then(() => {
              toast.show(`${removing.mailbox} is removed.`);
              reload();
            })
          }
          onClose={() => setRemoving(null)}
        />
      )}
      {toast.node}
    </>
  );
}
