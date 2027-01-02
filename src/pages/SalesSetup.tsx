import { useState } from "react";
import { CheckCircle2, ExternalLink } from "lucide-react";

import { adminSalesApi, type KeyView, type SalesKeys, type SalesSettings, type SettingsChange, type WhatsappChange, type WhatsappProvider, type WhatsappSettings } from "@/components/admin/api/adminSalesApi";
import { Btn, Confirm, ErrorBox, fmtDate, inputCls, Loading, num, useLoad, useToast } from "@/components/admin/kit";
import { Field, Pill, Section } from "@/components/admin/primitives";
import { Choices } from "@/components/admin/strip";
import { Tick } from "./SalesPeople";

/**
 * AI providers that work with this, with their addresses. Prices of 31 December 2026, in dollars a million tokens.
 * The free models were tried on 1 January 2027: these two promise not to keep what they read. Other free ones learn from it, and it holds people's names.
 */
const PROVIDERS = [
  { id: "free", label: "OpenRouter, free", baseUrl: "https://openrouter.ai/api/v1", model: "z-ai/glm-5.3:free, google/gemma-4-31b-it:free", inPrice: 0, outPrice: 0, keys: "https://openrouter.ai/settings/keys" },
  { id: "openrouter", label: "OpenRouter, with credit", baseUrl: "https://openrouter.ai/api/v1", model: "z-ai/glm-5.3-flash", inPrice: 0.075, outPrice: 0.25, keys: "https://openrouter.ai/settings/keys" },
  { id: "groq", label: "Groq", baseUrl: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b", inPrice: 0.15, outPrice: 0.6, keys: "https://console.groq.com/keys" },
  { id: "xai", label: "xAI (Grok)", baseUrl: "https://api.x.ai/v1", model: "", inPrice: 1.25, outPrice: 2.5, keys: "https://console.x.ai" },
];

/** Free on OpenRouter: every model in the field ends in ":free". */
const isFree = (model?: string | null) => !!model && model.split(/[,\s]+/).filter(Boolean).every((m) => m.endsWith(":free") || m === "openrouter/free");
const providerOf = (a: { baseUrl?: string | null; model?: string | null }) => PROVIDERS.find((p) => p.baseUrl === a.baseUrl && (p.id !== "free" || isFree(a.model)));

export function SalesSetup({ onChange }: { onChange: () => void }) {
  const { data, error, reload, setData } = useLoad(() => adminSalesApi.settings(), []);
  const toast = useToast();
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const save = async (c: SettingsChange) => {
    setData(await adminSalesApi.save(c));
    toast.show("Saved.");
    onChange();
  };
  // Each card is drawn anew from what the server says after a save.
  const v = JSON.stringify(data).length + (data.mailbox ?? "");
  return (
    <>
      {toast.node}
      <Ai key={`ai${data.ai.baseUrl}${data.ai.keySet}`} title="1. The AI that writes" sub="Another account than the site's own, so selling never uses up what recruiters need. The free models are enough to begin with. With credit and the model set for it, one person with two follow-ups costs about $0.002." which="ai" s={data} save={save} say={toast.show} />
      <Mailbox s={data} save={save} onNew={(n) => { setData(n); onChange(); }} />
      <Sender key={`who${v}`} s={data} save={save} />
      <Finding key={`find${v}`} s={data} save={save} />
      <Amount key={`much${v}`} s={data} save={save} />
      <Ai key={`backup${data.backup.baseUrl}${data.backup.keySet}`} title="A second AI account" sub="Asked when the first one is busy or out of credit, so take another company. You can leave this empty." which="backup" s={data} save={save} say={toast.show} />
      <OwnKeys say={toast.show} />
      <Whatsapp say={toast.show} />
    </>
  );
}

type CardProps = { s: SalesSettings; save: (c: SettingsChange) => Promise<void> };

/** A form that saves one card and shows what went wrong in it. */
function Card({ title, sub, action, children, onSave, label = "Save" }: { title: string; sub?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; onSave: () => Promise<unknown>; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <Section title={title} sub={sub} action={action}>
      <form
        className="space-y-4 p-4 text-sm sm:p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setFailed(null);
          try {
            await onSave();
          } catch (x: any) {
            setFailed(x?.message || "That didn't work.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {children}
        {failed && <ErrorBox message={failed} />}
        <Btn type="submit" tone="primary" busy={busy}>{label}</Btn>
      </form>
    </Section>
  );
}

const Away = ({ to, children }: { to: string; children: React.ReactNode }) => (
  <a href={to} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">{children}<ExternalLink className="h-3 w-3" aria-hidden /></a>
);

function Secret({ label, set, value, onChange }: { label: string; set: boolean; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <input type="password" autoComplete="new-password" value={value} onChange={(e) => onChange(e.target.value)} placeholder={set ? "Saved. Type a new one to change it" : "Not set yet"} className={inputCls} />
    </Field>
  );
}

// ── the mailbox ────────────────────────────────────────────────────────

function Mailbox({ s, save, onNew }: CardProps & { onNew: (s: SalesSettings) => void }) {
  const [id, setId] = useState(s.googleId ?? "");
  const [secret, setSecret] = useState("");
  const [off, setOff] = useState(false);
  const [how, setHow] = useState(false);
  const connected = s.mailbox && !s.mailboxLostAt;
  const back = `${window.location.origin}/sales-mailbox`;
  return (
    <Card
      title="2. The mailbox it writes from"
      sub="One Google mailbox on a domain of its own, never finitezen.com: if people mark these mails as spam, the site's sign-in codes would go to spam too."
      label="Save and connect"
      action={connected ? <Pill tone="ok">Connected</Pill> : s.mailboxLostAt ? <Pill tone="bad">Has to be connected again</Pill> : <Pill tone="warn">Not connected</Pill>}
      onSave={async () => {
        await save({ googleId: id, ...(secret ? { googleSecret: secret } : {}) });
        window.location.href = (await adminSalesApi.connect()).url;
      }}
    >
      {s.mailbox && (
        <p className="flex flex-wrap items-center gap-2">
          <CheckCircle2 className={`h-4 w-4 ${connected ? "text-emerald-600" : "text-muted-foreground"}`} aria-hidden /> <b className="font-semibold">{s.mailbox}</b>
          {s.mailboxSince && <span className="text-muted-foreground">since {fmtDate(s.mailboxSince, false)}</span>}
          <Btn tone="danger" onClick={() => setOff(true)}>Disconnect</Btn>
        </p>
      )}
      {connected && <button type="button" onClick={() => setHow((h) => !h)} className="text-xs font-semibold text-primary hover:underline">{how ? "Hide the steps" : "How to connect another one"}</button>}
      {(how || !connected) && (
        <ol className="list-decimal space-y-1.5 pl-5 text-muted-foreground">
          <li>Buy a new domain (about ₹800 a year), like tryfinitezen.com, and a Google Workspace mailbox on it, like yourname@tryfinitezen.com.</li>
          <li>In Google Workspace, switch on SPF, DKIM and DMARC for that domain. Today shows whether they are there.</li>
          <li>In <Away to="https://console.cloud.google.com/apis/library/gmail.googleapis.com">Google Cloud</Away>, signed in with that new mailbox: make a project, switch on the Gmail API, and set the consent screen to <b className="font-semibold text-foreground">Internal</b>. Then Google asks for no check of the app.</li>
          <li>Make an OAuth client (Web application) with this redirect address: <code className="rounded bg-muted px-1.5 py-0.5 text-foreground [overflow-wrap:anywhere]">{back}</code></li>
          <li>Put its client id and secret in here and press Save and connect.</li>
        </ol>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Google client id"><input required value={id} onChange={(e) => setId(e.target.value)} placeholder="….apps.googleusercontent.com" className={inputCls} /></Field>
        <Secret label="Google client secret" set={s.googleSecretSet} value={secret} onChange={setSecret} />
      </div>
      {s.mailbox && <MoreMailboxes />}
      {off && <Confirm title="Disconnect the mailbox?" body="Nothing is sent or read any more until you connect one again. What was written stays." confirmLabel="Disconnect" danger onClose={() => setOff(false)} onConfirm={async () => onNew(await adminSalesApi.disconnect())} />}
    </Card>
  );
}

// ── the AI ─────────────────────────────────────────────────────────────

function Ai({ title, sub, which, s, save, say }: CardProps & { title: string; sub: string; which: "ai" | "backup"; say: (m: string) => void }) {
  const a = s[which];
  const known = providerOf(a);
  const [provider, setProvider] = useState(known?.id ?? (a.baseUrl ? "other" : which === "ai" ? "free" : "groq"));
  const begin = PROVIDERS.find((p) => p.id === provider);
  const [v, setV] = useState({ baseUrl: a.baseUrl || begin?.baseUrl || "", model: a.model || begin?.model || "", inPrice: String(a.inPrice || begin?.inPrice || 0), outPrice: String(a.outPrice || begin?.outPrice || 0) });
  const [key, setKey] = useState("");
  const [tested, setTested] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const p = PROVIDERS.find((x) => x.id === provider);
  const router = provider === "openrouter" || provider === "free";
  return (
    <Card title={title} sub={sub} action={a.keySet && a.baseUrl && a.model ? <Pill tone="ok">Set</Pill> : <Pill tone={which === "ai" ? "warn" : "muted"}>Not set</Pill>} onSave={() => save({ [which]: { baseUrl: v.baseUrl, model: v.model, inPrice: Number(v.inPrice) || 0, outPrice: Number(v.outPrice) || 0, ...(key ? { key } : {}) } })}>
      <Choices
        wrap
        label="Provider"
        value={provider}
        onChange={(id) => {
          setProvider(id);
          const n = PROVIDERS.find((x) => x.id === id);
          if (n) setV({ baseUrl: n.baseUrl, model: n.model, inPrice: String(n.inPrice), outPrice: String(n.outPrice) });
        }}
        options={[...PROVIDERS.map((x) => ({ value: x.id, label: x.label })), { value: "other", label: "Another one" }]}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {provider === "other" && <Field label="Address (speaks the OpenAI way)"><input value={v.baseUrl} onChange={(e) => setV({ ...v, baseUrl: e.target.value })} placeholder="https://…/v1" className={inputCls} /></Field>}
        <Field label="Model"><input value={v.model} onChange={(e) => setV({ ...v, model: e.target.value })} placeholder="The model's name at the provider" className={inputCls} /></Field>
        <Secret label="Key" set={a.keySet} value={key} onChange={setKey} />
        {!router && <Field label="Price in, $ a million tokens"><input inputMode="decimal" value={v.inPrice} onChange={(e) => setV({ ...v, inPrice: e.target.value })} className={inputCls} /></Field>}
        {!router && <Field label="Price out, $ a million tokens"><input inputMode="decimal" value={v.outPrice} onChange={(e) => setV({ ...v, outPrice: e.target.value })} className={inputCls} /></Field>}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        {p && <Away to={p.keys}>Get a key from {router ? "OpenRouter" : p.label}</Away>}
        {provider === "free" ? (
          <>
            <Away to="https://openrouter.ai/models?q=free">Free models</Away>
            <p className="basis-full">
              It costs nothing. You get 50 questions a day, enough for about 10 new messages and the answers to people who write back. Once you have ever bought $10 of credit there, it is 1,000 a day, still free. The agent divides them itself.
            </p>
            <p className="basis-full">Free models are often busy. It waits, tries again, and asks the next one in the list. Put commas between them, three at most.</p>
          </>
        ) : provider === "openrouter" ? (
          <>
            <Away to="https://openrouter.ai/settings/credits">Add credit</Away>
            <Away to="https://openrouter.ai/models">All models</Away>
            <span>It says itself what each answer cost.</span>
          </>
        ) : (
          <span>The prices are only for the cost shown here.</span>
        )}
      </div>
      {a.keySet && (
        <div className="flex flex-wrap items-center gap-3">
          <Btn busy={busy} onClick={async () => {
            setBusy(true);
            setFailed(null);
            setTested(null);
            try {
              const said = (await adminSalesApi.testAi(which === "backup")).said;
              setTested(said);
              say("It works.");
            } catch (e: any) {
              setFailed(e?.message || "It didn't answer.");
            } finally {
              setBusy(false);
            }
          }}>Test it</Btn>
          {tested && <span className="text-emerald-700 dark:text-emerald-300">{tested}</span>}
        </div>
      )}
      {failed && <ErrorBox message={failed} />}
    </Card>
  );
}

// ── who writes, how much, where from ───────────────────────────────────

function Sender({ s, save }: CardProps) {
  const [v, setV] = useState({ senderName: s.senderName ?? "", senderRole: s.senderRole ?? "", reportTo: s.reportTo ?? "", postalAddress: s.postalAddress ?? "" });
  const put = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  return (
    <Card title="3. Whose name is under the mails" sub="Use a real person's name: people answer a person, and it is that person they will talk to." onSave={() => save(v)}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name"><input required value={v.senderName} onChange={put("senderName")} className={inputCls} /></Field>
        <Field label="Role"><input value={v.senderRole} onChange={put("senderRole")} placeholder="Founder" className={inputCls} /></Field>
        <Field label="Tell me by mail at"><input type="email" value={v.reportTo} onChange={put("reportTo")} placeholder="when someone needs me, and every Monday" className={inputCls} /></Field>
        <Field label="Postal address (needed for the USA)"><input value={v.postalAddress} onChange={put("postalAddress")} className={inputCls} /></Field>
      </div>
    </Card>
  );
}

function Num({ label, value, onChange, min, max }: { label: string; value: number; onChange: (n: number) => void; min: number; max: number }) {
  return <Field label={label}><input type="number" required min={min} max={max} value={Number.isNaN(value) ? "" : value} onChange={(e) => onChange(e.target.valueAsNumber)} className={inputCls} /></Field>;
}

function Amount({ s, save }: CardProps) {
  const [v, setV] = useState({ goalPerDay: s.goalPerDay, startPerDay: s.startPerDay, addPerWeek: s.addPerWeek, maxPerDay: s.maxPerDay, fromHour: s.fromHour, toHour: s.toHour, linkedinPerDay: s.linkedinPerDay, aiCallsPerDay: s.aiCallsPerDay });
  const [follow, setFollow] = useState(s.followUpDays.join(", "));
  const [saturdays, setSaturdays] = useState(s.saturdays);
  const [alone, setAlone] = useState(s.answerAlone);
  const [linkedin, setLinkedin] = useState(s.linkedin);
  const put = (k: keyof typeof v) => (n: number) => setV({ ...v, [k]: n });
  return (
    <Card
      title="How much it may do"
      sub={`More than ${s.hardCap} mails a day from one mailbox isn't possible here: that is what gets a mailbox closed.`}
      onSave={() => {
        const days = follow.split(/[ ,]+/).filter(Boolean).map(Number);
        if (days.some((d) => !Number.isInteger(d))) throw new Error("Write the days as numbers, like 3, 6.");
        return save({ ...v, followUpDays: days, saturdays, answerAlone: alone, linkedin });
      }}
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Num label="Goal: plans a day" value={v.goalPerDay} onChange={put("goalPerDay")} min={1} max={100} />
        <Num label="Mails a day at first" value={v.startPerDay} onChange={put("startPerDay")} min={1} max={s.hardCap} />
        <Num label="More each week" value={v.addPerWeek} onChange={put("addPerWeek")} min={0} max={10} />
        <Num label="Most mails a day" value={v.maxPerDay} onChange={put("maxPerDay")} min={1} max={s.hardCap} />
        <Num label="From (hour, India)" value={v.fromHour} onChange={put("fromHour")} min={6} max={20} />
        <Num label="Until (hour)" value={v.toHour} onChange={put("toHour")} min={8} max={22} />
        <Field label="Follow-ups after (days)"><input value={follow} onChange={(e) => setFollow(e.target.value)} placeholder="3, 6" className={inputCls} /></Field>
        <Num label="LinkedIn messages a day" value={v.linkedinPerDay} onChange={put("linkedinPerDay")} min={0} max={20} />
        <Num label="AI questions a day" value={v.aiCallsPerDay} onChange={put("aiCallsPerDay")} min={20} max={5000} />
      </div>
      <div className="space-y-2">
        <Tick on={alone} onChange={setAlone}>Answer simple questions by itself (when it works by itself). Everything else waits for you.</Tick>
        <Tick on={linkedin} onChange={setLinkedin}>Write LinkedIn messages for me to send</Tick>
        <Tick on={saturdays} onChange={setSaturdays}>Write on Saturdays too</Tick>
      </div>
    </Card>
  );
}

function Finding({ s, save }: CardProps) {
  const [cities, setCities] = useState(s.cities.join(", "));
  const [usa, setUsa] = useState(s.countries.includes("US"));
  const [india, setIndia] = useState(s.countries.includes("IN"));
  const [serper, setSerper] = useState(s.useSerper);
  const [exa, setExa] = useState(s.useExa);
  const [agencies, setAgencies] = useState(s.agencies);
  const [n, setN] = useState({ searchesPerDay: s.searchesPerDay, agencySearchesPerDay: s.agencySearchesPerDay, apolloPerMonth: s.apolloPerMonth, checksPerDay: s.checksPerDay });
  const [apollo, setApollo] = useState("");
  const [checker, setChecker] = useState("");
  return (
    <Card
      title="Where it finds people"
      sub="Google and Exa use sales' own keys once you add them below (Sales' own keys); until then, the site's accounts. Apollo and the address checker are optional: put in a key when you have one."
      onSave={() => save({
        cities: cities.split(",").map((c) => c.trim()).filter(Boolean),
        countries: [...(india ? ["IN"] : []), ...(usa ? ["US"] : [])],
        useSerper: serper, useExa: exa, agencies, ...n, ...(apollo ? { apolloKey: apollo } : {}), ...(checker ? { checkerKey: checker } : {}),
      })}
    >
      <div className="space-y-2">
        <Tick on={india} onChange={setIndia}>India</Tick>
        <Tick on={usa} onChange={setUsa}>USA (needs your postal address above)</Tick>
        <p className="text-xs text-muted-foreground">Saudi Arabia and other countries: only people who agreed may be written to. Bring them under People and tick that they agreed.</p>
      </div>
      <Field label="Cities"><textarea rows={2} value={cities} onChange={(e) => setCities(e.target.value)} className={inputCls} /></Field>
      <div className="space-y-2">
        <Tick on={serper} onChange={setSerper}>Google search (Serper): people who post their address themselves</Tick>
        <Tick on={exa} onChange={setExa}>Profile search (Exa): people with a public profile</Tick>
        <Tick on={agencies} onChange={setAgencies}>Small recruitment agencies too: their owners and recruiters, with their own searches and their own way of writing</Tick>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Num label="Searches a day" value={n.searchesPerDay} onChange={(x) => setN({ ...n, searchesPerDay: x })} min={0} max={200} />
        {agencies && <Num label="More searches a day for agencies" value={n.agencySearchesPerDay} onChange={(x) => setN({ ...n, agencySearchesPerDay: x })} min={0} max={100} />}
        <Num label="Apollo credits a month" value={n.apolloPerMonth} onChange={(x) => setN({ ...n, apolloPerMonth: x })} min={0} max={20000} />
        <Num label="Address checks a day" value={n.checksPerDay} onChange={(x) => setN({ ...n, checksPerDay: x })} min={0} max={5000} />
        <Secret label="Apollo key" set={s.apolloSet} value={apollo} onChange={setApollo} />
        <Secret label="Reoon key (address checker)" set={s.checkerSet} value={checker} onChange={setChecker} />
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <Away to="https://app.apollo.io/#/settings/integrations/api">Apollo keys</Away>
        <Away to="https://emailverifier.reoon.com">Reoon</Away>
        <span>Up to {num(n.checksPerDay)} addresses a day are checked before they are written to.</span>
      </p>
    </Card>
  );
}

// ── sales' own keys ────────────────────────────────────────────────────

const Rest = ({ k }: { k?: KeyView }) =>
  k?.restsUntil ? <span className="text-xs text-amber-700 dark:text-amber-300">Rests until {fmtDate(k.restsUntil)}{k.why ? `: ${k.why}` : ""}</span> : k?.why ? <span className="text-xs text-red-700">{k.why}</span> : null;

/** Four Serper and four Exa keys, and the third and fourth AI account. Each is asked when the one before it is used up. */
function OwnKeys({ say }: { say: (m: string) => void }) {
  const { data, error, reload, setData } = useLoad(() => adminSalesApi.keys(), []);
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return <OwnKeysForm key={JSON.stringify(data)} k={data} onNew={setData} say={say} />;
}

function OwnKeysForm({ k, onNew, say }: { k: SalesKeys; onNew: (k: SalesKeys) => void; say: (m: string) => void }) {
  const slots = Array.from({ length: k.most }, (_, i) => i);
  const [serper, setSerper] = useState<string[]>(slots.map(() => ""));
  const [exa, setExa] = useState<string[]>(slots.map(() => ""));
  const [gone, setGone] = useState<Record<string, boolean>>({});
  const [more, setMore] = useState(k.more.map((a) => ({ baseUrl: a.baseUrl ?? "", model: a.model ?? "", key: "", inPrice: String(a.inPrice || 0), outPrice: String(a.outPrice || 0) })));
  const [tested, setTested] = useState<Record<number, string>>({});
  const place = (typed: string[], what: string) => slots.map((i) => (gone[`${what}${i}`] ? "" : typed[i] || null));
  const resting = [...k.serper, ...k.exa, ...k.moreRests, k.backupRest].some((x) => x.restsUntil);
  const keyRow = (what: "serper" | "exa", label: string, typed: string[], set: (v: string[]) => void, had: KeyView[]) => (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-muted-foreground">{label}{(what === "serper" ? k.siteSerper : k.siteExa) && " (none yet: sales still uses the site's account)"}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {slots.map((i) => (
          <div key={i} className="space-y-1">
            <Secret label={`${label} key ${i + 1}`} set={i < had.length && !gone[`${what}${i}`]} value={typed[i]} onChange={(v) => set(typed.map((x, j) => (j === i ? v : x)))} />
            <div className="flex flex-wrap items-center gap-2">
              <Rest k={had[i]} />
              {i < had.length && !gone[`${what}${i}`] && <button type="button" className="text-xs text-red-700 hover:underline" onClick={() => setGone({ ...gone, [`${what}${i}`]: true })}>Take it out</button>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
  return (
    <Card
      title="Sales' own keys"
      sub="Apart from hiring's: selling never uses up what recruiters' searches need. Up to four of each. They are asked in order; when one is used up or refused, the next one is asked, and the used-up one rests until the provider's next day (5:30 in the morning, India)."
      action={resting ? <Btn onClick={async () => { onNew(await adminSalesApi.saveKeys({ rested: true })); say("Every key is asked again."); }}>Ask resting keys again</Btn> : undefined}
      onSave={async () => {
        onNew(await adminSalesApi.saveKeys({
          serper: place(serper, "serper"),
          exa: place(exa, "exa"),
          more: more.map((a) => ({ baseUrl: a.baseUrl, model: a.model, inPrice: Number(a.inPrice) || 0, outPrice: Number(a.outPrice) || 0, ...(a.key ? { key: a.key } : {}) })),
        }));
        say("Saved.");
      }}
    >
      {keyRow("serper", "Google (Serper)", serper, setSerper, k.serper)}
      {keyRow("exa", "Profiles (Exa)", exa, setExa, k.exa)}
      <Rest k={k.backupRest} />
      {more.map((a, i) => (
        <div key={i} className="space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">AI account {i + 3} (asked after the second one; any provider that speaks the OpenAI way)</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Address"><input value={a.baseUrl} onChange={(e) => setMore(more.map((x, j) => (j === i ? { ...x, baseUrl: e.target.value } : x)))} placeholder="https://…/v1" className={inputCls} /></Field>
            <Field label="Model"><input value={a.model} onChange={(e) => setMore(more.map((x, j) => (j === i ? { ...x, model: e.target.value } : x)))} className={inputCls} /></Field>
            <Secret label="Key" set={k.more[i].keySet} value={a.key} onChange={(v) => setMore(more.map((x, j) => (j === i ? { ...x, key: v } : x)))} />
            <div className="flex items-end gap-3">
              {k.more[i].keySet && (
                <Btn onClick={async () => {
                  try {
                    setTested({ ...tested, [i]: (await adminSalesApi.testAccount(i + 2)).said });
                  } catch (e: any) {
                    setTested({ ...tested, [i]: e?.message || "It didn't answer." });
                  }
                }}>Test it</Btn>
              )}
              <Rest k={k.moreRests[i]} />
            </div>
          </div>
          {tested[i] && <p className="text-xs">{tested[i]}</p>}
        </div>
      ))}
    </Card>
  );
}

// ── WhatsApp ───────────────────────────────────────────────────────────

/** Read on 2 January 2027 from each provider's own pricing page. Meta's own price for India comes on top of every one of them. */
const WA: { id: WhatsappProvider; label: string; price: string }[] = [
  { id: "OFF", label: "Off", price: "Nothing is sent on WhatsApp." },
  { id: "META", label: "Meta directly (cheapest)", price: "Only Meta's price: about ₹0.86 for a first message (marketing), about ₹0.12 for one that only answers, and answers within 24 hours of their message mostly free. 360dialog and other providers that take Meta's form go here too, with their own address and key header." },
  { id: "GUPSHUP", label: "Gupshup", price: "Meta's price and $0.001 a message." },
  { id: "TWILIO", label: "Twilio", price: "Meta's price and $0.005 a message, in and out." },
];

function Whatsapp({ say }: { say: (m: string) => void }) {
  const { data, error, reload, setData } = useLoad(() => adminSalesApi.whatsapp(), []);
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return <WhatsappForm key={JSON.stringify(data)} w={data} onNew={setData} say={say} />;
}

function WhatsappForm({ w, onNew, say }: { w: WhatsappSettings; onNew: (w: WhatsappSettings) => void; say: (m: string) => void }) {
  const [provider, setProvider] = useState<WhatsappProvider>(w.provider ?? "OFF");
  const [v, setV] = useState({
    metaUrl: w.metaUrl ?? "https://graph.facebook.com/v21.0", metaPhoneId: w.metaPhoneId ?? "", metaHeader: w.metaHeader ?? "", gupshupApp: w.gupshupApp ?? "", gupshupNumber: w.gupshupNumber ?? "",
    twilioSid: w.twilioSid ?? "", twilioNumber: w.twilioNumber ?? "", template: w.template ?? "", language: w.language ?? "en", templateText: w.templateText ?? "",
  });
  const [secret, setSecret] = useState({ metaToken: "", metaSecret: "", gupshupKey: "", twilioToken: "" });
  const [perDay, setPerDay] = useState(w.perDay);
  const [to, setTo] = useState("");
  const [tested, setTested] = useState<string | null>(null);
  const put = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });
  const typed = Object.fromEntries(Object.entries(secret).filter(([, x]) => x)) as WhatsappChange;
  return (
    <Card
      title="WhatsApp"
      sub="Only for people who agreed to it: they asked for WhatsApp and gave their number in a message, wrote to our number first, or you ticked it on the person. The first message is the template Meta approved; after that it answers like a mail, from what we sell and what you told it, and what only you may decide waits for you. Off until you pick a provider."
      action={provider === "OFF" ? <Pill tone="muted">Off</Pill> : <Pill tone="ok">{WA.find((x) => x.id === provider)?.label}</Pill>}
      onSave={async () => {
        onNew(await adminSalesApi.saveWhatsapp({ provider, ...v, perDay, ...typed }));
        say("Saved.");
      }}
    >
      <Choices wrap label="Provider" value={provider} onChange={(x) => setProvider(x as WhatsappProvider)} options={WA.map((x) => ({ value: x.id, label: x.label }))} />
      <p className="text-xs text-muted-foreground">{WA.find((x) => x.id === provider)?.price}</p>
      {provider === "META" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Address"><input value={v.metaUrl} onChange={put("metaUrl")} className={inputCls} /></Field>
          <Field label="Phone number id (Meta)"><input value={v.metaPhoneId} onChange={put("metaPhoneId")} placeholder="Empty for a provider whose address is for one number" className={inputCls} /></Field>
          <Secret label="Access token or API key" set={w.metaTokenSet} value={secret.metaToken} onChange={(x) => setSecret({ ...secret, metaToken: x })} />
          <Field label="Key header (empty for Meta)"><input value={v.metaHeader} onChange={put("metaHeader")} placeholder="D360-API-KEY for 360dialog" className={inputCls} /></Field>
          <Secret label="App secret (Meta), to check what it posts" set={w.metaSecretSet} value={secret.metaSecret} onChange={(x) => setSecret({ ...secret, metaSecret: x })} />
        </div>
      )}
      {provider === "GUPSHUP" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="App name"><input value={v.gupshupApp} onChange={put("gupshupApp")} className={inputCls} /></Field>
          <Field label="Our WhatsApp number"><input value={v.gupshupNumber} onChange={put("gupshupNumber")} placeholder="+91 …" className={inputCls} /></Field>
          <Secret label="API key" set={w.gupshupKeySet} value={secret.gupshupKey} onChange={(x) => setSecret({ ...secret, gupshupKey: x })} />
        </div>
      )}
      {provider === "TWILIO" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Account SID"><input value={v.twilioSid} onChange={put("twilioSid")} placeholder="AC…" className={inputCls} /></Field>
          <Field label="Our WhatsApp number"><input value={v.twilioNumber} onChange={put("twilioNumber")} placeholder="+91 …" className={inputCls} /></Field>
          <Secret label="Auth token" set={w.twilioTokenSet} value={secret.twilioToken} onChange={(x) => setSecret({ ...secret, twilioToken: x })} />
        </div>
      )}
      {provider !== "OFF" && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={provider === "TWILIO" ? "Template's Content SID" : provider === "GUPSHUP" ? "Template id" : "Template name"}><input value={v.template} onChange={put("template")} className={inputCls} /></Field>
            {provider === "META" && <Field label="Template language"><input value={v.language} onChange={put("language")} placeholder="en" className={inputCls} /></Field>}
            <Num label="First messages a day" value={perDay} onChange={setPerDay} min={0} max={50} />
          </div>
          <Field label="The template's words, as Meta approved them, with {{1}} for the first name">
            <textarea rows={3} value={v.templateText} onChange={put("templateText")} placeholder="Hi {{1}}, it's Nadia from FiniteZen. You asked me to write here on WhatsApp. … Reply STOP and I won't write again." className={inputCls} />
          </Field>
          {w.hook && (
            <p className="text-xs text-muted-foreground">
              Give the provider this address for messages that come in (for Meta, the same secret at its end is the verify token): <code className="rounded bg-muted px-1.5 py-0.5 text-foreground [overflow-wrap:anywhere]">{w.hook}</code>
            </p>
          )}
          <p className="text-xs text-muted-foreground">{num(w.agreed)} people agreed to WhatsApp so far.</p>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Test it on your own number"><input value={to} onChange={(e) => setTo(e.target.value)} placeholder="+91 …" className={inputCls} /></Field>
            <Btn disabled={!to.trim()} onClick={async () => {
              try {
                setTested((await adminSalesApi.testWhatsapp(to)).said);
              } catch (e: any) {
                setTested(e?.message || "It didn't work.");
              }
            }}>Send a test</Btn>
          </div>
          {tested && <p className="text-xs">{tested}</p>}
        </>
      )}
    </Card>
  );
}

// ── more mailboxes ─────────────────────────────────────────────────────

/** Up to four more mailboxes, each connected like the first, each growing from a few mails a day on its own. */
function MoreMailboxes() {
  const { data, error, reload } = useLoad(() => adminSalesApi.mailboxes(), []);
  const [gone, setGone] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return null;
  const more = data.filter((b) => b.slot > 0);
  const total = data.filter((b) => b.connected).reduce((n, b) => n + b.cap, 0);
  return (
    <div className="space-y-2 rounded-lg border p-3">
      <p className="text-xs font-semibold text-muted-foreground">
        Mailboxes that write: {data.length} of 5. Each sends at most 30 a day, starting with a few and growing each week from its own first mail. Today they may send {total} in all.
        People stay with the mailbox that first wrote to them. They use the same Google client, so each has to be a mailbox in the same Google Workspace; its domain may be another one, with its own SPF, DKIM and DMARC.
      </p>
      <ul className="space-y-1.5">
        {data.map((b) => (
          <li key={b.slot} className="flex flex-wrap items-center gap-2">
            <b className="font-semibold">{b.mailbox}</b>
            {b.connected ? <Pill tone="ok">{b.sentToday} of {b.cap} today</Pill> : <Pill tone="bad">Has to be connected again</Pill>}
            {b.restsUntil && <span className="text-xs text-amber-700 dark:text-amber-300">Rests until {fmtDate(b.restsUntil)}{b.why ? `: ${b.why}` : ""}</span>}
            {b.slot > 0 && !b.connected && <Btn busy={busy} onClick={async () => { setBusy(true); try { window.location.href = (await adminSalesApi.connect(b.slot)).url; } catch (e: any) { setFailed(e?.message || "That didn't work."); setBusy(false); } }}>Connect again</Btn>}
            {b.slot > 0 && <Btn tone="danger" onClick={() => setGone(b.slot)}>Disconnect</Btn>}
          </li>
        ))}
      </ul>
      {data.length < 5 && (
        <Btn busy={busy} onClick={async () => {
          setBusy(true);
          setFailed(null);
          try {
            window.location.href = (await adminSalesApi.connect(more.length + 1)).url;
          } catch (e: any) {
            setFailed(e?.message || "That didn't work.");
            setBusy(false);
          }
        }}>Connect another mailbox</Btn>
      )}
      {failed && <ErrorBox message={failed} />}
      {gone != null && <Confirm title="Disconnect this mailbox?" body="It sends and reads nothing any more. The people it wrote to get their next mails from the first mailbox, in a new conversation." confirmLabel="Disconnect" danger onClose={() => setGone(null)} onConfirm={async () => { await adminSalesApi.disconnect(gone); setGone(null); reload(); }} />}
    </div>
  );
}
