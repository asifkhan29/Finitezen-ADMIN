import { useEffect, useState } from "react";
import { Copy, ExternalLink } from "lucide-react";

import {
  adminSalesApi, MAIL_KIND, MAIL_STATE, type MailKind, type MailRow, type MailState, type PeopleFilter,
} from "@/components/admin/api/adminSalesApi";
import { Btn, Confirm, DataTable, Dialog, Empty, ErrorBox, fmtDate, inputCls, Loading, num, Select, useLoad, useToast } from "@/components/admin/kit";
import { Field, Pill, SearchInput, Section } from "@/components/admin/primitives";
import { Choices } from "@/components/admin/strip";
import { copy } from "./Sales";
import { Pager, PersonDialog } from "./SalesPeople";

const STATES: MailState[] = ["WAITING", "QUEUED", "SENT", "FAILED", "STOPPED"];
/** The address the last test went to, kept in this browser. */
const MY_ADDRESS = "fz_test_email_to";

export function SalesMails({ onChange }: { onChange: () => void }) {
  const [state, setState] = useState<MailState | "">("");
  const [kind, setKind] = useState<MailKind | "">("");
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [person, setPerson] = useState<string | null>(null);
  const [sendAll, setSendAll] = useState(false);
  const toast = useToast();
  useEffect(() => {
    const t = setTimeout(() => { setQ(typed); setPage(0); }, 350);
    return () => clearTimeout(t);
  }, [typed]);
  const { data, error, loading, reload } = useLoad(() => adminSalesApi.mails({ state, kind, q }, page), [state, kind, q, page]);
  const changed = () => { reload(); onChange(); };
  const mail = data?.rows.find((r) => r.mail.id === open);
  const clean = (data?.rows ?? []).filter((r) => r.mail.state === "WAITING" && r.mail.channel === "EMAIL" && !r.mail.problems?.length);
  return (
    <>
      {toast.node}
      <SearchInput value={typed} onChange={setTyped} placeholder="Address or words in the mail" />
      <Choices
        label="Show"
        value={state}
        onChange={(v) => { setState(v as MailState | ""); setPage(0); }}
        options={[{ value: "", label: "All" }, ...STATES.map((s) => ({ value: s, label: s === "WAITING" ? "Waiting" : MAIL_STATE[s].label, n: data?.byState[s] ?? 0 }))]}
      />
      <Select label="Kind" value={kind} onChange={(v) => { setKind(v as MailKind | ""); setPage(0); }} options={[{ value: "", label: "Every kind" }, ...(["FIRST", "FOLLOW_UP", "ANSWER", "OWN", "CARE"] as MailKind[]).map((k) => ({ value: k, label: MAIL_KIND[k] }))]} />
      {error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : !data ? (
        <Loading />
      ) : (
        <Section
          title={`${num(data.total)} ${data.total === 1 ? "mail" : "mails"}`}
          sub="To write your own mail, choose people under People."
          action={state === "WAITING" && clean.length > 1 && <Btn tone="primary" onClick={() => setSendAll(true)}>Send all {num(clean.length)} on this page</Btn>}
        >
          <div className={loading ? "opacity-60" : ""}>
            <DataTable<MailRow>
              rows={data.rows}
              keyOf={(r) => r.mail.id}
              step={50}
              what="mails"
              onOpen={(r) => setOpen(r.mail.id)}
              empty="No mails here yet."
              cols={[
                {
                  label: "Mail",
                  lead: true,
                  cell: ({ mail: m }) => (
                    <span className="block max-w-xl">
                      <button type="button" onClick={() => setOpen(m.id)} className="text-left font-semibold hover:underline">{m.subject || (m.channel === "LINKEDIN" ? "LinkedIn message" : m.channel === "WHATSAPP" ? "WhatsApp message" : "(no subject)")}</button>
                      <span className="line-clamp-2 text-xs text-muted-foreground">{m.body?.replace(/\s+/g, " ")}</span>
                    </span>
                  ),
                },
                { label: "To", cell: (r) => <span className="block min-w-44 [overflow-wrap:anywhere]">{r.name || r.mail.to}<span className="block text-xs text-muted-foreground">{r.name && r.mail.to}</span></span> },
                { label: "Kind", cell: (r) => <>{r.mail.channel === "WHATSAPP" && r.mail.kind === "FIRST" ? "First message" : MAIL_KIND[r.mail.kind]}<span className="block text-xs text-muted-foreground">{r.strategy}</span></> },
                { label: "State", cell: ({ mail: m }) => (m.state === "WAITING" && m.problems?.length ? <><Pill tone="muted">Held back</Pill><span className="mt-1 block text-xs text-muted-foreground">didn't pass the checks</span></> : <Pill tone={MAIL_STATE[m.state].tone}>{MAIL_STATE[m.state].label}</Pill>) },
                { label: "When", cell: ({ mail: m }) => <span className="whitespace-nowrap">{fmtDate(m.sentAt ?? m.createdAt)}</span> },
              ]}
            />
          </div>
          <Pager page={page} size={data.size} total={data.total} onPage={setPage} />
        </Section>
      )}
      {mail && <MailDialog key={mail.mail.id} r={mail} onClose={() => setOpen(null)} onDone={(m, stay) => { toast.show(m); changed(); if (!stay) setOpen(null); }} onPerson={() => { setOpen(null); setPerson(mail.mail.leadId); }} />}
      {person && <PersonDialog id={person} onClose={() => setPerson(null)} onChange={changed} />}
      {sendAll && (
        <Confirm
          title={`Send these ${num(clean.length)}?`}
          body="They go out one by one, minutes apart, inside your hours and the day's number. Mails that didn't pass the checks are left here."
          confirmLabel="Send them"
          onClose={() => setSendAll(false)}
          onConfirm={async () => {
            const r = await adminSalesApi.sendMails(clean.map((c) => c.mail.id));
            toast.show(`${num(r.sent)} will go out.`);
            changed();
          }}
        />
      )}
    </>
  );
}

function MailDialog({ r, onClose, onDone, onPerson }: { r: MailRow; onClose: () => void; onDone: (m: string, stay?: boolean) => void; onPerson: () => void }) {
  const m = r.mail;
  const canStop = m.state === "WAITING" || m.state === "QUEUED";
  // The first WhatsApp message goes out in the words Meta approved: it can be sent or stopped, not changed.
  const canChange = canStop && !(m.channel === "WHATSAPP" && m.kind === "FIRST");
  const canSubject = m.channel === "EMAIL" && (m.kind === "FIRST" || m.kind === "OWN");
  const [subject, setSubject] = useState(m.subject ?? "");
  const [body, setBody] = useState(m.body ?? "");
  const [whole, setWhole] = useState(r.whole ?? "");
  const [problems, setProblems] = useState(m.problems ?? []);
  const [saved, setSaved] = useState({ subject: m.subject ?? "", body: m.body ?? "" });
  const [wish, setWish] = useState("");
  const [to, setTo] = useState(() => localStorage.getItem(MY_ADDRESS) ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const dirty = subject !== saved.subject || body !== saved.body;
  const act = async (what: string, run: () => Promise<void>) => {
    setBusy(what);
    setFailed(null);
    try {
      await run();
    } catch (e: any) {
      setFailed(e?.message || "That didn't work.");
    } finally {
      setBusy(null);
    }
  };
  const take = (n: MailRow) => {
    setSubject(n.mail.subject ?? "");
    setBody(n.mail.body ?? "");
    setSaved({ subject: n.mail.subject ?? "", body: n.mail.body ?? "" });
    setWhole(n.whole ?? "");
    setProblems(n.mail.problems ?? []);
  };
  const save = async () => { if (dirty) take(await adminSalesApi.changeMail(m.id, subject, body)); };
  return (
    <Dialog wide title={`${m.channel === "WHATSAPP" ? "WhatsApp message" : MAIL_KIND[m.kind]} to ${r.name || m.to || "someone"}`} onClose={onClose}>
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          {m.state === "WAITING" && m.problems?.length ? <Pill tone="muted">Held back</Pill> : <Pill tone={MAIL_STATE[m.state].tone}>{MAIL_STATE[m.state].label}</Pill>}
          {r.strategy && <Pill>{r.strategy}</Pill>}
          <button type="button" onClick={onPerson} className="text-xs font-semibold text-primary hover:underline">About this person</button>
          {m.sentAt && <span className="text-xs text-muted-foreground">{fmtDate(m.sentAt)}</span>}
        </div>
        {m.error && <p className="px-note px-note--warn px-3.5 py-2.5">{m.error}</p>}
        {problems.length > 0 && canChange && (
          <div className="px-note px-note--warn px-3.5 py-2.5">
            <p className="font-semibold">Held back, because:</p>
            <ul className="mt-1 list-disc pl-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>
        )}
        {canChange ? (
          <>
            {canSubject && <Field label="Subject"><input value={subject} onChange={(e) => setSubject(e.target.value)} className={inputCls} /></Field>}
            <Field label="Text"><textarea rows={9} value={body} onChange={(e) => setBody(e.target.value)} className={inputCls} /></Field>
          </>
        ) : m.subject ? (
          <p className="font-semibold">{m.subject}</p>
        ) : canStop && <p className="text-muted-foreground">This is the template Meta approved. Its words are changed in Setup, WhatsApp, and at Meta.</p>}
        {whole && !dirty && (
          <div>
            <p className="text-xs font-semibold text-muted-foreground">{canStop ? "As it will arrive" : "As it was sent"}</p>
            <p className="px-tile mt-1 whitespace-pre-line px-4 py-3 [overflow-wrap:anywhere]">{whole}</p>
          </div>
        )}
        {m.why && <p className="text-muted-foreground">Why it wrote this: {m.why}</p>}
        {failed && <ErrorBox message={failed} />}
        <div className="flex flex-wrap gap-2">
          {m.state === "WAITING" && <Btn tone="primary" busy={busy === "send"} onClick={() => act("send", async () => { await save(); await adminSalesApi.sendMail(m.id); onDone("It goes out at the next free moment."); })}>{dirty ? "Save and send" : "Send"}</Btn>}
          {canChange && dirty && <Btn busy={busy === "save"} onClick={() => act("save", async () => { await save(); onDone("Saved.", true); })}>Save</Btn>}
          <Btn onClick={() => copy(`${subject ? `${subject}\n\n` : ""}${dirty ? body : whole || body}`).then(() => onDone("Copied.", true))}><Copy className="h-3.5 w-3.5" aria-hidden /> Copy</Btn>
          {canStop && <Btn tone="danger" busy={busy === "stop"} onClick={() => act("stop", async () => { await adminSalesApi.stopMail(m.id); onDone("Stopped."); })}>Don't send</Btn>}
        </div>
        {canChange && (m.kind === "FIRST" || m.kind === "FOLLOW_UP" || m.kind === "CARE") && (
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); act("again", async () => { take(await adminSalesApi.rewriteMail(m.id, wish)); onDone("Written new.", true); }); }}>
            <div className="min-w-0 flex-1 basis-60"><Field label="Let it write this new. What should be different?"><input value={wish} onChange={(e) => setWish(e.target.value)} placeholder="Shorter, and ask about Pune" className={inputCls} /></Field></div>
            <Btn type="submit" busy={busy === "again"}>Write new</Btn>
          </form>
        )}
        {m.channel === "EMAIL" && (
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); act("test", async () => { if (canChange) await save(); const s = await adminSalesApi.testMail(m.id, to); localStorage.setItem(MY_ADDRESS, s.to); onDone(`Sent to ${s.to}. Look whether it is in the inbox or in spam.`, true); }); }}>
            <div className="min-w-0 flex-1 basis-60"><Field label="Send it to yourself first"><input type="email" required value={to} onChange={(e) => setTo(e.target.value)} placeholder="you@gmail.com" className={inputCls} /></Field></div>
            <Btn type="submit" busy={busy === "test"}>Send a test</Btn>
          </form>
        )}
      </div>
    </Dialog>
  );
}

// ── your own mail to chosen people ─────────────────────────────────────

export function OwnMail({ to, count, onClose, onDone }: { to: { ids: string[] } | { all: PeopleFilter }; count: number; onClose: () => void; onDone: (m: string) => void }) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("Hi {first_name},\n\n");
  const [me, setMe] = useState(() => localStorage.getItem(MY_ADDRESS) ?? "");
  const [seen, setSeen] = useState<{ subject: string; body: string; name: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  // An empty choice is no choice: the server reads "" as a word it doesn't know.
  const who = "ids" in to ? to : { all: Object.fromEntries(Object.entries(to.all).filter(([, v]) => v)) as PeopleFilter };
  const act = async (what: string, run: () => Promise<void>) => {
    setBusy(what);
    setFailed(null);
    setSaid(null);
    try {
      await run();
    } catch (e: any) {
      setFailed(e?.message || "That didn't work.");
    } finally {
      setBusy(null);
    }
  };
  const ready = subject.trim() && body.trim();
  return (
    <Dialog wide title={`Your own mail to ${num(count)} ${count === 1 ? "person" : "people"}`} onClose={onClose}>
      <div className="space-y-4 text-sm">
        <Field label="Subject"><input value={subject} onChange={(e) => { setSubject(e.target.value); setSeen(null); }} className={inputCls} /></Field>
        <Field label="Text"><textarea rows={8} value={body} onChange={(e) => { setBody(e.target.value); setSeen(null); }} className={inputCls} /></Field>
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          Put in:
          {["{first_name}", "{company}", "{city}", "{link}"].map((w) => <button key={w} type="button" onClick={() => { setBody((b) => b + w); setSeen(null); }} className="rounded-full border px-2.5 py-1 font-mono hover:bg-muted">{w}</button>)}
        </p>
        {seen && (
          <div>
            <p className="text-xs font-semibold text-muted-foreground">As {seen.name || "the first one"} gets it</p>
            <p className="px-tile mt-1 whitespace-pre-line px-4 py-3 [overflow-wrap:anywhere]"><b className="font-semibold">{seen.subject}</b>{"\n\n"}{seen.body}</p>
          </div>
        )}
        {failed && <ErrorBox message={failed} />}
        {said && <p className="px-note px-3.5 py-2.5">{said}</p>}
        <p className="text-xs text-muted-foreground">They go out one by one inside the day's number, before the agent's own mails. People who said no or asked us to stop are left out. Who doesn't answer gets the agent's follow-ups.</p>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 basis-56"><Field label="Send it to yourself first"><input type="email" value={me} onChange={(e) => setMe(e.target.value)} placeholder="you@gmail.com" className={inputCls} /></Field></div>
          <Btn busy={busy === "test"} disabled={!ready || !me.trim()} onClick={() => act("test", async () => { setSeen(await adminSalesApi.ownTest({ ...who, subject, body, to: me })); localStorage.setItem(MY_ADDRESS, me.trim()); setSaid(`Sent to ${me.trim()}.`); })}>Send a test</Btn>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn busy={busy === "see"} disabled={!ready} onClick={() => act("see", async () => setSeen(await adminSalesApi.ownTest({ ...who, subject, body })))}>Show me one</Btn>
          <Btn
            tone="primary"
            busy={busy === "send"}
            disabled={!ready || !seen}
            title={seen ? undefined : "Look at one first"}
            onClick={() => act("send", async () => {
              const r = await adminSalesApi.own({ ...who, subject, body });
              const left = r.left.length ? ` Left out: ${r.left.join("; ")}.` : "";
              if (r.queued === 0) return setSaid(`Nobody gets it.${left}`);
              onDone(`${num(r.queued)} will go out${r.off ? " once the agent is switched on" : r.days > 1 ? ` over about ${num(r.days)} working days` : ""}.${left}`);
              onClose();
            })}
          >
            Send to {num(count)}
          </Btn>
        </div>
      </div>
    </Dialog>
  );
}

// ── LinkedIn, sent by a person ─────────────────────────────────────────

export function SalesLinkedin({ onChange }: { onChange: () => void }) {
  const { data, error, reload } = useLoad(() => adminSalesApi.mails({ state: "WAITING", channel: "LINKEDIN", kind: "FIRST" }, 0), []);
  const [person, setPerson] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();
  const act = async (id: string, run: () => Promise<unknown>, done: string) => {
    setBusy(id);
    setFailed(null);
    try {
      await run();
      toast.show(done);
      await reload();
      onChange();
    } catch (e: any) {
      setFailed(e?.message || "That didn't work.");
    } finally {
      setBusy(null);
    }
  };
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return (
    <>
      {toast.node}
      {failed && <ErrorBox message={failed} />}
      <Section title="To send today" sub="Copy the note, open the profile, press Connect and Add a note. Then press “I sent it”. When they answer, paste it in: open the person here.">
        {data.rows.length === 0 ? (
          <Empty>Nothing to send. It writes these for people who have a LinkedIn profile but no email address.</Empty>
        ) : (
          <ul className="divide-y">
            {data.rows.map(({ mail: m, ...r }) => (
              <li key={m.id} className="space-y-2.5 px-4 py-4 text-sm sm:px-5">
                <p className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => setPerson(m.leadId)} className="font-semibold hover:underline">{r.name || "No name"}</button>
                  <span className="text-xs text-muted-foreground">{[r.company, r.city, r.strategy].filter(Boolean).join(" · ")}</span>
                </p>
                <p className="px-tile whitespace-pre-line px-4 py-3">{m.body}</p>
                {(m.problems?.length ?? 0) > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">Read it well before you send it: {m.problems!.join(" ")}</p>}
                <div className="flex flex-wrap gap-2">
                  <Btn tone="primary" onClick={() => copy(m.body ?? "").then(() => toast.show("Copied."))}><Copy className="h-3.5 w-3.5" aria-hidden /> Copy</Btn>
                  {r.linkedin && <a className="px-btn px-btn--soft" href={`https://www.${r.linkedin}`} target="_blank" rel="noreferrer">Open profile <ExternalLink className="h-3.5 w-3.5" aria-hidden /></a>}
                  <Btn busy={busy === m.id} onClick={() => act(m.id, () => adminSalesApi.sentByHand(m.id), "Noted.")}>I sent it</Btn>
                  <Btn tone="danger" disabled={busy === m.id} onClick={() => act(m.id, () => adminSalesApi.stopMail(m.id), "Left out.")}>Not this one</Btn>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {person && <PersonDialog id={person} onClose={() => setPerson(null)} onChange={() => { reload(); onChange(); }} />}
    </>
  );
}
