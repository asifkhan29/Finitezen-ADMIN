import { useEffect, useRef, useState } from "react";
import { ExternalLink, Plus, Upload } from "lucide-react";

import {
  adminSalesApi, LEAD_STATUS, MAIL_KIND, MAIL_STATE, SOURCE, type AgencyProfile, type Imported, type LeadRow, type LeadSource, type LeadStatus, type PeopleFilter, type Person, type PersonChange,
} from "@/components/admin/api/adminSalesApi";
import { Btn, Confirm, DataTable, Dialog, Empty, ErrorBox, fmtDate, fmtDay, inputCls, Loading, num, Select, useLoad, useToast } from "@/components/admin/kit";
import { Field, Pill, SearchInput, Section } from "@/components/admin/primitives";
import { Choices } from "@/components/admin/strip";
import { OwnMail } from "./SalesMails";
import { Said } from "./Sales";

const SHOWN: LeadStatus[] = ["READY", "WRITTEN", "INTERESTED", "ANSWERED", "SIGNED_UP", "TRIAL", "PAID", "NOT_NOW", "DONE", "NO", "STOPPED", "BOUNCED", "SKIPPED", "NEW"];

export function SalesPeople() {
  const [f, setF] = useState<PeopleFilter>({ status: "" });
  const [typed, setTyped] = useState("");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [bring, setBring] = useState(false);
  const [adding, setAdding] = useState(false);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [writing, setWriting] = useState<"chosen" | "all" | null>(null);
  const toast = useToast();
  useEffect(() => {
    const t = setTimeout(() => {
      setF((x) => (x.q === typed ? x : { ...x, q: typed }));
      setPage(0);
    }, 350);
    return () => clearTimeout(t);
  }, [typed]);
  const { data, error, loading, reload } = useLoad(() => adminSalesApi.people(f, page), [f, page]);
  const narrow = (n: PeopleFilter) => {
    setF((x) => ({ ...x, ...n }));
    setPage(0);
    setChosen(new Set());
  };
  const all = data ? Object.values(data.byStatus).reduce((a, b) => a + b, 0) : 0;
  const tick = (id: string) =>
    setChosen((c) => {
      const n = new Set(c);
      if (!n.delete(id)) n.add(id);
      return n;
    });

  return (
    <>
      {toast.node}
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={typed} onChange={setTyped} placeholder="Name, address, company or city" />
        <Btn tone="primary" onClick={() => setBring(true)}><Upload className="h-4 w-4" aria-hidden /> Bring people</Btn>
        <Btn onClick={() => setAdding(true)}><Plus className="h-4 w-4" aria-hidden /> Add one</Btn>
      </div>
      <Choices
        label="Show"
        value={f.status ?? ""}
        onChange={(v) => narrow({ status: v as LeadStatus | "" })}
        options={[{ value: "", label: "Everyone", n: all }, ...SHOWN.filter((s) => data?.byStatus[s]).map((s) => ({ value: s, label: LEAD_STATUS[s].label, n: data?.byStatus[s] }))]}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Select
          label="Found where"
          value={f.source ?? ""}
          onChange={(v) => narrow({ source: v as LeadSource | "" })}
          options={[{ value: "", label: "Found anywhere" }, ...(Object.keys(SOURCE) as LeadSource[]).map((s) => ({ value: s, label: SOURCE[s][0].toUpperCase() + SOURCE[s].slice(1) }))]}
        />
        {(data?.lists.length ?? 0) > 0 && (
          <Select label="List" value={f.list ?? ""} onChange={(v) => narrow({ list: v })} options={[{ value: "", label: "All lists" }, ...data!.lists.map((l) => ({ value: l, label: l }))]} />
        )}
        <Select label="With" value={f.has ?? ""} onChange={(v) => narrow({ has: v as "" | "email" | "linkedin" })} options={[{ value: "", label: "With or without address" }, { value: "email", label: "With an email address" }, { value: "linkedin", label: "With LinkedIn" }]} />
      </div>
      {error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : !data ? (
        <Loading />
      ) : (
        <Section
          title={`${num(data.total)} ${data.total === 1 ? "person" : "people"}`}
          action={
            data.total > 0 && (
              <>
                {chosen.size > 0 && <Btn tone="primary" onClick={() => setWriting("chosen")}>Write to {num(chosen.size)} chosen</Btn>}
                <Btn onClick={() => setWriting("all")}>Write to all {num(data.total)}</Btn>
              </>
            )
          }
        >
          <div className={loading ? "opacity-60" : ""}>
            <DataTable<LeadRow>
              rows={data.rows}
              keyOf={(p) => p.id}
              step={50}
              what="people"
              onOpen={(p) => setOpen(p.id)}
              empty="Nobody here yet. Bring your own list, or press “Look for people” under Today."
              cols={[
                {
                  label: "Who",
                  lead: true,
                  cell: (p) => (
                    <span className="flex items-start gap-3">
                      <input type="checkbox" aria-label={`Choose ${p.name || p.email || "this person"}`} checked={chosen.has(p.id)} onChange={() => tick(p.id)} className="mt-1 h-4 w-4 accent-violet-600" />
                      <span className="min-w-0 md:min-w-48">
                        <button type="button" onClick={() => setOpen(p.id)} className="text-left font-semibold [overflow-wrap:anywhere] hover:underline">{p.name || p.email || "No name"}</button>
                        <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">{p.name ? p.email ?? "no email address" : p.title}</span>
                      </span>
                    </span>
                  ),
                },
                { label: "Work", cell: (p) => <span className="block max-w-72">{p.audience === "AGENCY" && <Pill tone="info">Agency</Pill>} {[p.title, p.agency ?? p.company].filter(Boolean).join(", ") || "—"}<Small>{p.city}</Small></span> },
                { label: "Now", cell: (p) => <><Pill tone={LEAD_STATUS[p.status].tone}>{LEAD_STATUS[p.status].label}</Pill>{p.note && <Small>{p.note}</Small>}</> },
                { label: "Mails", right: true, cell: (p) => num(p.messages) },
                { label: "Last", cell: (p) => (p.lastSentAt ? <span className="whitespace-nowrap">{fmtDay(p.lastSentAt)}{p.nextAt && <Small>next {fmtDay(p.nextAt)}</Small>}</span> : "—") },
                { label: "Strategy", cell: (p) => <>{p.strategy || "—"}<Small>{p.source === "OWN" ? p.foundIn : p.source ? `from ${SOURCE[p.source]}` : null}</Small></> },
              ]}
            />
          </div>
          <Pager page={page} size={data.size} total={data.total} onPage={setPage} />
        </Section>
      )}
      {open && <PersonDialog id={open} onClose={() => setOpen(null)} onChange={reload} />}
      {bring && <Bring onClose={() => setBring(false)} onDone={(m) => { toast.show(m); reload(); }} />}
      {adding && <AddOne onClose={() => setAdding(false)} onDone={() => { toast.show("Added."); reload(); }} />}
      {writing && (
        <OwnMail
          to={writing === "chosen" ? { ids: [...chosen] } : { all: f }}
          count={writing === "chosen" ? chosen.size : data?.total ?? 0}
          onClose={() => setWriting(null)}
          onDone={(m) => { toast.show(m); setChosen(new Set()); reload(); }}
        />
      )}
    </>
  );
}

const Small = ({ children }: { children: React.ReactNode }) => (children ? <span className="block text-xs text-muted-foreground">{children}</span> : null);

export function Pager({ page, size, total, onPage }: { page: number; size: number; total: number; onPage: (p: number) => void }) {
  if (total <= size) return null;
  const last = Math.ceil(total / size) - 1;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground sm:px-5">
      <span>{num(page * size + 1)} to {num(Math.min(total, (page + 1) * size))} of {num(total)}</span>
      <span className="flex gap-2"><Btn disabled={page === 0} onClick={() => onPage(page - 1)}>Before</Btn><Btn disabled={page >= last} onClick={() => onPage(page + 1)}>Next</Btn></span>
    </div>
  );
}

// ── one person ─────────────────────────────────────────────────────────

export function PersonDialog({ id, onClose, onChange }: { id: string; onClose: () => void; onChange: () => void }) {
  const { data, error, reload, setData } = useLoad(() => adminSalesApi.person(id), [id]);
  return (
    <Dialog wide title={data?.lead.name || data?.lead.email || "One person"} onClose={onClose}>
      {error ? <ErrorBox message={error} onRetry={reload} /> : !data ? <Loading /> : <PersonView p={data} onNew={(p) => { setData(p); onChange(); }} onGone={() => { onChange(); onClose(); }} />}
    </Dialog>
  );
}

function PersonView({ p, onNew, onGone }: { p: Person; onNew: (p: Person) => void; onGone: () => void }) {
  const l = p.lead;
  const [edit, setEdit] = useState(false);
  const [ask, setAsk] = useState<"block" | "delete" | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const act = async (run: () => Promise<Person>) => {
    setBusy(true);
    setFailed(null);
    try {
      onNew(await run());
      return true;
    } catch (e: any) {
      setFailed(e?.message || "That didn't work.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  const steps: [string, string | null | undefined][] = [["Signed up", l.signedUpAt], ["Trial began", l.trialAt], ["Trial ends", l.trialEndsAt], ["Topped up", l.toppedUpAt], ["Bought a plan", l.paidAt]];
  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={LEAD_STATUS[l.status].tone}>{LEAD_STATUS[l.status].label}</Pill>
        {l.byHand && <Pill tone="info">You took them over</Pill>}
        {l.agreed && <Pill tone="ok">Agreed to hear from us</Pill>}
        {p.strategy && <Pill>{p.strategy}</Pill>}
      </div>
      {l.note && <p>{l.note}</p>}
      {p.law && l.messages === 0 && <p className="px-note px-note--warn px-3.5 py-2.5">No first mail goes to them: {p.law}</p>}
      {edit ? (
        <EditPerson p={p} busy={busy} onCancel={() => setEdit(false)} onSave={async (c) => { if (await act(() => adminSalesApi.changePerson(l.id, c))) setEdit(false); }} />
      ) : (
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          <Row k="Email" v={l.email ? <>{l.email}{l.emailState !== "UNCHECKED" && l.emailState !== "NONE" && <span className="text-muted-foreground"> ({{ OK: "checked", RISKY: "not sure", BAD: "doesn't work" }[l.emailState as "OK" | "RISKY" | "BAD"]})</span>}</> : "None"} />
          <Row k="LinkedIn" v={l.linkedin ? <a className="inline-flex items-center gap-1 text-primary hover:underline" href={`https://www.${l.linkedin}`} target="_blank" rel="noreferrer">{l.linkedin.replace("linkedin.com/in/", "")}<ExternalLink className="h-3 w-3" aria-hidden /></a> : "None"} />
          <Row k="Work" v={[l.title, l.company].filter(Boolean).join(", ") || "Not known"} />
          <Row k="Where" v={[l.city, l.country].filter(Boolean).join(", ") || "Not known"} />
          {l.phone && <Row k="Phone" v={l.phone} />}
          {l.whatsapp && <Row k="WhatsApp" v={<>+{l.whatsapp} <span className="text-muted-foreground">({l.whatsappWhy})</span></>} />}
          {!!l.clicks && <Row k="Opened our link" v={`${l.clicks} ${l.clicks === 1 ? "day" : "days"}, first ${fmtDate(l.clickedAt)}`} />}
          <Row k="Found in" v={l.foundIn?.startsWith("http") ? <a className="text-primary [overflow-wrap:anywhere] hover:underline" href={l.foundIn} target="_blank" rel="noreferrer">{l.foundIn.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)}</a> : l.foundIn || "Not known"} />
          <Row k="Fits" v={`${l.score} of 100: ${l.scoreWhy ?? ""}`} />
          {l.audience === "AGENCY" && l.agency && <AgencyRows a={l.agency} />}
          {steps.filter(([, at]) => at).map(([k, at]) => <Row key={k} k={k} v={fmtDate(at)} />)}
        </dl>
      )}
      {!edit && l.facts.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-muted-foreground">What it knows about them, and may mention</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">{l.facts.map((f) => <li key={f.text} className="[overflow-wrap:anywhere]">{f.text}</li>)}</ul>
        </div>
      )}
      {failed && <ErrorBox message={failed} />}
      {!edit && (
        <div className="flex flex-wrap gap-2">
          <Btn onClick={() => setEdit(true)}>Change</Btn>
          {!p.blocked && <Btn busy={busy} onClick={() => act(() => adminSalesApi.changePerson(l.id, { byHand: !l.byHand }))}>{l.byHand ? "Give back to the agent" : "I'll take this one"}</Btn>}
          {l.status === "SKIPPED" && l.messages === 0 && !p.blocked && <Btn busy={busy} onClick={() => act(() => adminSalesApi.changePerson(l.id, { status: "READY" }))}>Write to them after all</Btn>}
          {l.status === "READY" && <Btn busy={busy} onClick={() => act(() => adminSalesApi.changePerson(l.id, { status: "SKIPPED" }))}>Not a fit</Btn>}
          {l.messages > 0 && ["WRITTEN", "ANSWERED", "DONE", "NOT_NOW"].includes(l.status) && <Btn busy={busy} onClick={() => act(() => adminSalesApi.changePerson(l.id, { status: "INTERESTED" }))}>Mark as interested</Btn>}
          {!p.blocked && !l.whatsapp && (l.phone || l.messages > 0) && <Btn busy={busy} onClick={() => { const n = window.prompt("They agreed to WhatsApp? Their number, with the country:", l.phone ?? "+91 "); if (n) act(() => adminSalesApi.whatsappYes(l.id, n, true)); }}>They agreed to WhatsApp</Btn>}
          {l.whatsapp && <Btn busy={busy} onClick={() => act(() => adminSalesApi.whatsappYes(l.id, "", false))}>No more WhatsApp</Btn>}
          {!p.blocked && <Btn tone="danger" onClick={() => setAsk("block")}>Never write again</Btn>}
          <Btn tone="danger" onClick={() => setAsk("delete")}>Delete</Btn>
        </div>
      )}
      {!edit && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">Everything written</p>
          {p.mails.length === 0 && <Empty>Nothing yet.</Empty>}
          {p.mails.map((m) =>
            m.state === "SENT" || m.state === "RECEIVED" ? (
              <Said key={m.id} who={m.kind === "THEIRS" ? "They" : MAIL_KIND[m.kind] + (m.channel === "LINKEDIN" ? " (LinkedIn)" : m.channel === "WHATSAPP" ? " (WhatsApp)" : "") + ": we"} at={m.sentAt ?? m.createdAt} text={(m.subject && m.kind !== "THEIRS" ? `${m.subject}\n\n` : "") + (m.body ?? "")} />
            ) : (
              <p key={m.id} className="text-xs text-muted-foreground">{MAIL_KIND[m.kind]}: {MAIL_STATE[m.state].label.toLowerCase()}{m.error ? `. ${m.error}` : ""}</p>
            ),
          )}
        </div>
      )}
      {!edit && l.linkedin && !p.blocked && l.messages > 0 && (
        <Field label="Did they answer on LinkedIn? Paste it here.">
          <textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} className={inputCls} />
          <Btn className="mt-2" busy={busy} disabled={!reply.trim()} onClick={async () => { if (await act(() => adminSalesApi.theySaid(l.id, reply))) setReply(""); }}>Add their answer</Btn>
        </Field>
      )}
      {ask === "block" && <Confirm title="Never write to them again?" body="Everything that waits for them is stopped. It holds for every list they are on, and can't be undone." confirmLabel="Never write again" danger onClose={() => setAsk(null)} onConfirm={async () => onNew(await adminSalesApi.blockPerson(l.id))} />}
      {ask === "delete" && (
        <Confirm title="Delete this person?" body="Everything we know about them and every message is removed. Only the address stays on the list of people we never write to, so they aren't found again." confirmLabel="Delete" danger onClose={() => setAsk(null)} onConfirm={async () => { await adminSalesApi.deletePerson(l.id); onGone(); }} />
      )}
    </div>
  );
}

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div>
    <dt className="text-xs text-muted-foreground">{k}</dt>
    <dd className="[overflow-wrap:anywhere]">{v}</dd>
  </div>
);

const FIELDS = [["name", "Name"], ["email", "Email"], ["title", "Work"], ["company", "Company"], ["city", "City"], ["country", "Country"], ["linkedin", "LinkedIn"], ["phone", "Phone"]] as const;

function EditPerson({ p, busy, onSave, onCancel }: { p?: Person; busy: boolean; onSave: (c: PersonChange) => void; onCancel: () => void }) {
  const l = p?.lead;
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(FIELDS.map(([k]) => [k, l?.[k] ?? (k === "country" ? "IN" : "")])));
  const [facts, setFacts] = useState((l?.facts ?? []).map((f) => f.text).join("\n"));
  const [agreed, setAgreed] = useState(l?.agreed ?? false);
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const c: PersonChange = { ...Object.fromEntries(FIELDS.map(([k]) => [k, v[k].trim()]).filter(([k, s]) => s !== (l?.[k as "name"] ?? ""))), agreed, facts: facts.split("\n").map((x) => x.trim()).filter(Boolean) };
        onSave(c);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map(([k, label]) => <Field key={k} label={label}><input value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} className={inputCls} /></Field>)}
      </div>
      <Field label="What it may mention about them, one a line"><textarea rows={4} value={facts} onChange={(e) => setFacts(e.target.value)} className={inputCls} /></Field>
      <Tick on={agreed} onChange={setAgreed}>They agreed to hear from us, or know us</Tick>
      <div className="flex justify-end gap-2"><Btn onClick={onCancel}>Cancel</Btn><Btn type="submit" tone="primary" busy={busy}>Save</Btn></div>
    </form>
  );
}

export function Tick({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex items-start gap-2.5 text-sm">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-violet-600" />
      <span>{children}</span>
    </label>
  );
}

function AddOne({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <Dialog wide title="Add a person" onClose={onClose}>
      {failed && <div className="mb-3"><ErrorBox message={failed} /></div>}
      <EditPerson
        busy={busy}
        onCancel={onClose}
        onSave={async (c) => {
          setBusy(true);
          setFailed(null);
          try {
            await adminSalesApi.addPerson(c);
            onDone();
            onClose();
          } catch (e: any) {
            setFailed(e?.message || "That didn't work.");
          } finally {
            setBusy(false);
          }
        }}
      />
    </Dialog>
  );
}

// ── your own list ──────────────────────────────────────────────────────

const COLUMN: Record<string, string> = { email: "Email", linkedin: "LinkedIn", first: "First name", last: "Last name", name: "Name", company: "Company", title: "Work", phone: "Phone", city: "City", country: "Country", about: "About them" };

function Bring({ onClose, onDone }: { onClose: () => void; onDone: (m: string) => void }) {
  const [text, setText] = useState("");
  const [list, setList] = useState("");
  const [country, setCountry] = useState("IN");
  const [agreed, setAgreed] = useState(false);
  const [whatsapp, setWhatsapp] = useState(false);
  const [seen, setSeen] = useState<Imported | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const run = async (save: boolean) => {
    setBusy(true);
    setFailed(null);
    try {
      const r = await adminSalesApi.bring({ text, list, country, agreed, save, whatsapp });
      if (!save) return setSeen(r);
      onDone(`${num(r.added)} added${r.known ? `, ${num(r.known)} were on the list already` : ""}${r.blocked ? `, ${num(r.blocked)} had asked us to stop` : ""}${r.unreadable ? `, ${num(r.unreadable)} had no address` : ""}.`);
      onClose();
    } catch (e: any) {
      setFailed(e?.message || "That didn't work.");
    } finally {
      setBusy(false);
    }
  };
  const keys = seen ? Object.keys(COLUMN).filter((k) => seen.sample.some((s) => s[k])) : [];
  return (
    <Dialog wide title="Bring people" onClose={onClose}>
      <div className="space-y-4">
        <Field label="Paste a table from Excel or Google Sheets, a CSV, or one person a line">
          <textarea rows={7} value={text} onChange={(e) => { setText(e.target.value); setSeen(null); }} placeholder={"Name, Email, City\nAsha Rao, asha@example.com, Pune"} className={`${inputCls} font-mono text-xs`} />
        </Field>
        <input ref={file} type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" className="hidden" onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          if (f.size > 5_000_000) return setFailed("That file is too big: 5 MB at most.");
          setText(await f.text());
          setSeen(null);
          if (!list) setList(f.name.replace(/\.[^.]+$/, ""));
        }} />
        <Btn onClick={() => file.current?.click()}><Upload className="h-3.5 w-3.5" aria-hidden /> Choose a CSV file</Btn>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name of this list"><input value={list} onChange={(e) => setList(e.target.value)} placeholder="HR meetup December" className={inputCls} /></Field>
          <Choices wrap label="Country, where the list doesn't say" value={country} onChange={(v) => { setCountry(v); setSeen(null); }} options={[{ value: "IN", label: "India" }, { value: "US", label: "USA" }, { value: "SA", label: "Saudi Arabia" }]} />
        </div>
        <Tick on={agreed} onChange={setAgreed}>They agreed to hear from us, or already know us. Tick this only when it is true: in Saudi Arabia and most other countries nobody else may be written to.</Tick>
        <Tick on={whatsapp} onChange={setWhatsapp}>They agreed to WhatsApp messages from us. Then a "WhatsApp" column is enough to bring someone, and only those numbers are written to on WhatsApp. Tick this only when it is true: Meta closes numbers that write to people who didn't ask.</Tick>
        {failed && <ErrorBox message={failed} />}
        {seen && (
          <div className="space-y-2 text-sm">
            <p><b className="font-semibold">{num(seen.rows)} rows</b>{seen.unreadable > 0 && `, ${num(seen.unreadable)} without an address that are left out`}. This is how the first ones are read:</p>
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-left text-xs">
                <thead><tr>{keys.map((k) => <th key={k} className="whitespace-nowrap px-3 py-2 font-semibold text-muted-foreground">{COLUMN[k]}</th>)}</tr></thead>
                <tbody>{seen.sample.map((s, i) => <tr key={i} className="border-t">{keys.map((k) => <td key={k} className="max-w-52 truncate px-3 py-2">{s[k]}</td>)}</tr>)}</tbody>
              </table>
            </div>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Btn onClick={onClose}>Cancel</Btn>
          {seen ? <Btn tone="primary" busy={busy} onClick={() => run(true)}>Add {num(seen.rows - seen.unreadable)}</Btn> : <Btn tone="primary" busy={busy} disabled={!text.trim()} onClick={() => run(false)}>Look at it first</Btn>}
        </div>
      </div>
    </Dialog>
  );
}

/** Their agency as the web shows it: each value links to the page it was read on, and what no page showed says so. */
function AgencyRows({ a }: { a: AgencyProfile }) {
  const from = (v: React.ReactNode, link?: string | null) =>
    link?.startsWith("http") ? <a className="text-primary [overflow-wrap:anywhere] hover:underline" href={link} target="_blank" rel="noreferrer">{v}</a> : v;
  return (
    <>
      <Row k="Agency" v={a.name ? from(a.name, a.nameFrom) : "Name not known"} />
      <Row k="Their role" v={a.roleWord ? from(a.roleWord, a.roleFrom) : "Not known"} />
      <Row k="Size" v={a.size ? from(a.size, a.sizeFrom) : "Not known"} />
      <Row k="Hires for" v={a.sectors.length ? from(a.sectors.join(", "), a.sectorsFrom) : "Not known"} />
      <Row k="Website" v={a.website ? from(a.website, a.websiteFrom) : "Not known"} />
      <Row k="Suits us" v={a.fit ?? (a.suits ? "Yes" : "No")} />
    </>
  );
}
