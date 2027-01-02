import { useState } from "react";
import { Copy, Plus, Sparkles } from "lucide-react";

import { adminSalesApi, type Lever, type Prompt, type PromptKey, type Strategy, type StrategyChange, type StrategyState, type Tried, type Way } from "@/components/admin/api/adminSalesApi";
import { Btn, Dialog, Empty, ErrorBox, fmtDate, fmtDay, inputCls, Loading, num, useLoad, useToast } from "@/components/admin/kit";
import { Field, Pill, Section } from "@/components/admin/primitives";
import { Choices } from "@/components/admin/strip";
import { FunnelRow } from "./Sales";
import { Tick } from "./SalesPeople";
import { ToldIt } from "./SalesQuestions";

const STATE: Record<StrategyState, { label: string; tone: "ok" | "info" | "muted" | "bad" }> = {
  WORKING: { label: "Works", tone: "ok" },
  RUNNING: { label: "Being tried", tone: "info" },
  PAUSED: { label: "Waiting", tone: "muted" },
  FAILED: { label: "Ended", tone: "bad" },
};
const LEVER: Record<Lever, string> = { WHO: "Who it writes to", OPENING: "How it begins", OFFER: "What it offers", ASK: "What it asks", FORM: "Length and tone" };
const ORDER: StrategyState[] = ["WORKING", "RUNNING", "PAUSED", "FAILED"];

export function SalesStrategies() {
  const { data, error, reload } = useLoad(() => adminSalesApi.strategies(), []);
  const lessons = useLoad(() => adminSalesApi.lessons(), []);
  const [edit, setEdit] = useState<Partial<Strategy> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const toast = useToast();
  const act = async (what: string, run: () => Promise<string>) => {
    setBusy(what);
    setFailed(null);
    try {
      toast.show(await run());
      await reload();
    } catch (e: any) {
      setFailed(e?.message || "That didn't work.");
    } finally {
      setBusy(null);
    }
  };
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const ways = [...data].sort((a, b) => ORDER.indexOf(a.strategy.state) - ORDER.indexOf(b.strategy.state) || (b.share ?? 0) - (a.share ?? 0));
  return (
    <>
      {toast.node}
      <div className="flex flex-wrap gap-2">
        <Btn tone="primary" busy={busy === "think"} onClick={() => act("think", async () => `New: ${(await adminSalesApi.think()).name}`)}><Sparkles className="h-4 w-4" aria-hidden /> Think of a new one</Btn>
        <Btn onClick={() => setEdit({})}><Plus className="h-4 w-4" aria-hidden /> Write my own</Btn>
      </div>
      {failed && <ErrorBox message={failed} />}
      {ways.map((w) => (
        <WayCard
          key={w.strategy.id}
          w={w}
          busy={busy === w.strategy.id}
          onState={(state) => act(w.strategy.id, async () => { await adminSalesApi.changeStrategy(w.strategy.id, { state }); return "Changed."; })}
          onEdit={() => setEdit(w.strategy)}
          onCopy={() => setEdit({ ...w.strategy, id: undefined, name: `${w.strategy.name} 2`.slice(0, 60) })}
        />
      ))}
      <Section title="What it read on the web" sub="Every day it reads what gets mails answered now and what recruiters talk about. It uses this in the next mails.">
        {lessons.error ? (
          <div className="p-4"><ErrorBox message={lessons.error} onRetry={lessons.reload} /></div>
        ) : !lessons.data ? (
          <Loading />
        ) : lessons.data.length === 0 ? (
          <Empty>Nothing yet. It reads for the first time in the morning after you switch it on.</Empty>
        ) : (
          <ul className="divide-y">
            {lessons.data.map((l) => (
              <li key={l.id} className="px-4 py-3.5 text-sm sm:px-5">
                <p className="font-semibold">{fmtDay(l.id)} <span className="font-normal text-muted-foreground">{l.changed}</span></p>
                <ul className="mt-1.5 list-disc space-y-1.5 pl-5">
                  {l.points.map((p) => (
                    <li key={p.learned}>
                      {p.learned} <b className="font-semibold">{p.doThis}</b> {p.link && <a className="whitespace-nowrap text-xs text-primary hover:underline" href={p.link} target="_blank" rel="noreferrer">{hostOf(p.link)}</a>}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {edit && <EditStrategy s={edit} onClose={() => setEdit(null)} onDone={(m) => { toast.show(m); reload(); }} />}
    </>
  );
}

const hostOf = (link: string) => {
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return "source";
  }
};

function WayCard({ w, busy, onState, onEdit, onCopy }: { w: Way; busy: boolean; onState: (s: StrategyState) => void; onEdit: () => void; onCopy: () => void }) {
  const s = w.strategy;
  const [example, setExample] = useState(false);
  const on = s.state === "RUNNING" || s.state === "WORKING";
  const lines: [string, string | null | undefined][] = [["For", s.who], ["Begins with", s.opening], ["Offers", s.offer], ["Asks", s.ask], ["Form", s.form], ["Only for", s.needsPost ? "People who posted a position themselves" : null], ["Written for", s.forAgencies ? "People at small recruitment agencies" : null], ["Wrong if", s.wrongIf]];
  return (
    <Section
      title={s.name}
      sub={s.idea}
      action={<><Pill tone={STATE[s.state].tone}>{STATE[s.state].label}</Pill>{on && w.share != null && <Pill>gets {w.share}% of new people</Pill>}</>}
    >
      <div className="space-y-4 p-4 text-sm sm:p-5">
        {w.numbers ? <FunnelRow f={w.numbers} /> : <p className="text-muted-foreground">Nobody has been written to with this one yet.</p>}
        {s.learned && !on && <p className="px-note px-3.5 py-2.5"><b className="font-semibold">Learned:</b> {s.learned}</p>}
        <dl className="space-y-1.5">
          {lines.filter(([, v]) => v).map(([k, v]) => <div key={k} className="grid gap-x-3 sm:grid-cols-[7rem_1fr]"><dt className="text-muted-foreground">{k}</dt><dd>{v}</dd></div>)}
        </dl>
        {w.example && (
          <div>
            <button type="button" onClick={() => setExample((v) => !v)} className="text-xs font-semibold text-primary hover:underline">{example ? "Hide" : "Show"} the last mail written with it</button>
            {example && <p className="px-tile mt-1.5 whitespace-pre-line px-4 py-3">{w.example}</p>}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {on && <Btn busy={busy} onClick={() => onState("PAUSED")}>Pause</Btn>}
          {!on && <Btn busy={busy} tone={s.state === "PAUSED" ? "primary" : "default"} onClick={() => onState("RUNNING")}>{s.state === "FAILED" ? "Try it again" : "Start it"}</Btn>}
          {s.state !== "FAILED" && <Btn busy={busy} tone="danger" onClick={() => onState("FAILED")}>End it</Btn>}
          {w.numbers ? <Btn onClick={onCopy}><Copy className="h-3.5 w-3.5" aria-hidden /> Copy and change</Btn> : <Btn onClick={onEdit}>Change</Btn>}
          <span className="text-xs text-muted-foreground">Made by {s.madeBy?.toLowerCase() === "the agent" ? "the agent" : s.madeBy === "The start" ? "us, to begin with" : s.madeBy}, {fmtDay(s.createdAt)}</span>
        </div>
      </div>
    </Section>
  );
}

function EditStrategy({ s, onClose, onDone }: { s: Partial<Strategy>; onClose: () => void; onDone: (m: string) => void }) {
  const [v, setV] = useState({ name: s.name ?? "", idea: s.idea ?? "", who: s.who ?? "", opening: s.opening ?? "", offer: s.offer ?? "", ask: s.ask ?? "", form: s.form ?? "" });
  const [lever, setLever] = useState<Lever>(s.lever ?? "OPENING");
  const [searches, setSearches] = useState((s.searches ?? []).join("\n"));
  const [needsPost, setNeedsPost] = useState(!!s.needsPost);
  const [forAgencies, setForAgencies] = useState(!!s.forAgencies);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const put = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });
  return (
    <Dialog wide title={s.id ? "Change this strategy" : "A strategy of your own"} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setFailed(null);
          const c: StrategyChange = { ...v, lever, needsPost, forAgencies, searches: searches.split("\n").map((x) => x.trim()).filter(Boolean) };
          try {
            if (s.id) await adminSalesApi.changeStrategy(s.id, c);
            else await adminSalesApi.addStrategy(c);
            onDone(s.id ? "Saved." : "It is tried from the next mail on.");
            onClose();
          } catch (x: any) {
            setFailed(x?.message || "That didn't work.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Name"><input required value={v.name} onChange={put("name")} className={inputCls} /></Field>
        <Choices wrap label="What is new about it" value={lever} onChange={(l) => setLever(l as Lever)} options={(Object.keys(LEVER) as Lever[]).map((l) => ({ value: l, label: LEVER[l] }))} />
        <Field label="Why it should work"><input value={v.idea} onChange={put("idea")} className={inputCls} /></Field>
        <Field label="Who it is for"><input value={v.who} onChange={put("who")} className={inputCls} /></Field>
        <Field label="How the mail begins"><textarea required rows={2} value={v.opening} onChange={put("opening")} className={inputCls} /></Field>
        <Field label="What it offers"><input value={v.offer} onChange={put("offer")} className={inputCls} /></Field>
        <Field label="The question it ends with"><input required value={v.ask} onChange={put("ask")} className={inputCls} /></Field>
        <Field label="Length and tone"><input value={v.form} onChange={put("form")} className={inputCls} /></Field>
        <Tick on={needsPost} onChange={setNeedsPost}>It begins with a position they posted, so only people with such a post get it</Tick>
        <Tick on={forAgencies} onChange={setForAgencies}>It is for people at small recruitment agencies, not for freelancers</Tick>
        <Field label="Google searches that find these people, one a line ({city} is filled in)"><textarea rows={3} value={searches} onChange={(e) => setSearches(e.target.value)} className={inputCls} /></Field>
        {failed && <ErrorBox message={failed} />}
        <div className="flex justify-end gap-2"><Btn onClick={onClose}>Cancel</Btn><Btn type="submit" tone="primary" busy={busy}>Save</Btn></div>
      </form>
    </Dialog>
  );
}

// ── prompts ────────────────────────────────────────────────────────────

const CAN_TRY: PromptKey[] = ["FIRST_MAIL", "AGENCY_FIRST", "FOLLOW_UP", "LINKEDIN", "CARE"];

export function SalesPrompts() {
  const { data, error, reload, setData } = useLoad(() => adminSalesApi.prompts(), []);
  const [key, setKey] = useState<PromptKey>("BRIEF");
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const p = data.find((x) => x.key === key) ?? data[0];
  return (
    <>
      <Choices wrap label="Which one" value={p.key} onChange={(v) => setKey(v as PromptKey)} options={data.map((x) => ({ value: x.key, label: x.label, n: x.changed ? "yours" : undefined }))} />
      <EditPrompt key={p.key + (p.updatedAt ?? "")} p={p} onNew={(n) => setData(data.map((x) => (x.key === n.key ? n : x)))} />
      <ToldIt />
    </>
  );
}

function EditPrompt({ p, onNew }: { p: Prompt; onNew: (p: Prompt) => void }) {
  const [text, setText] = useState(p.text);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [tried, setTried] = useState<Tried | null>(null);
  const [old, setOld] = useState(false);
  const toast = useToast();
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
  return (
    <>
      {toast.node}
      <Section title={p.label} sub={p.what} action={p.changed && p.updatedAt ? <span className="text-xs text-muted-foreground">Changed {fmtDate(p.updatedAt)}</span> : undefined}>
        <div className="space-y-3 p-4 sm:p-5">
          <textarea aria-label={p.label} rows={18} value={text} onChange={(e) => setText(e.target.value)} className={`${inputCls} leading-relaxed`} />
          {failed && <ErrorBox message={failed} />}
          <div className="flex flex-wrap items-center gap-2">
            <Btn tone="primary" busy={busy === "save"} disabled={text === p.text} onClick={() => act("save", async () => { onNew(await adminSalesApi.savePrompt(p.key, text)); toast.show("Saved. It counts from the next mail on."); })}>Save</Btn>
            {CAN_TRY.includes(p.key) && <Btn busy={busy === "try"} onClick={() => act("try", async () => { setTried(null); setTried(await adminSalesApi.tryPrompt(p.key, text)); })}>Try it on a real person</Btn>}
            {p.changed && <Btn busy={busy === "back"} onClick={() => act("back", async () => { onNew(await adminSalesApi.restorePrompt(p.key)); toast.show("The first text counts again."); })}>Use the first text</Btn>}
            {p.before.length > 0 && <Btn onClick={() => setOld(true)}>Earlier texts ({num(p.before.length)})</Btn>}
          </div>
        </div>
      </Section>
      {tried && (
        <Section title={`What it would write to ${tried.name || "them"}`} sub={tried.strategy ? `With the strategy “${tried.strategy}”. Nothing was sent or kept.` : "Nothing was sent or kept."}>
          <div className="space-y-3 p-4 text-sm sm:p-5">
            {tried.skip ? <p>It wouldn't write to this person: {tried.skip}</p> : <p className="px-tile whitespace-pre-line px-4 py-3">{tried.subject && <><b className="font-semibold">{tried.subject}</b>{"\n\n"}</>}{tried.body}</p>}
            {tried.problems.length > 0 && <div className="px-note px-note--warn px-3.5 py-2.5"><p className="font-semibold">It wouldn't send this by itself:</p><ul className="list-disc pl-5">{tried.problems.map((x) => <li key={x}>{x}</li>)}</ul></div>}
          </div>
        </Section>
      )}
      {old && (
        <Dialog wide title={`Earlier texts: ${p.label}`} onClose={() => setOld(false)}>
          <ul className="space-y-4 text-sm">
            {p.before.map((b, i) => (
              <li key={i}>
                <p className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><span>Until it was changed{b.at ? `, from ${fmtDate(b.at)}` : ""}</span><Btn onClick={() => { setText(b.text); setOld(false); }}>Take this one</Btn></p>
                <p className="px-tile mt-1.5 max-h-60 overflow-y-auto whitespace-pre-line px-4 py-3">{b.text}</p>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </>
  );
}
