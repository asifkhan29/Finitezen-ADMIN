import { useState } from "react";
import { Check, Copy, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CountryPill, Field, Pill, Section, Stat } from "@/components/admin/primitives";
import { adminGrowthApi, PERIODS, type Brought, type CreatorRow, type Period } from "@/components/admin/api/adminGrowthApi";
import { Bars, Btn, Confirm, DataTable, DayColumns, Dialog, Empty, ErrorBox, fmtDate, fmtDay, inputCls, Loading, num, useLoad, useToast } from "@/components/admin/kit";
import { Page, PageFrame } from "@/components/admin/page";
import { PAGES } from "@/components/admin/pages";
import { Choices } from "@/components/admin/strip";
import { sums } from "./WhoDidWhat";

/* LINKS WE GIVE TO CREATORS (finitezen.com/?via=rahul): who came with each, signed up, tried and paid.
   Not "Refer and earn" (Credits), which is one user inviting another and pays credits. */

const SITE = "finitezen.com";
export const linkOf = (code: string) => `https://${SITE}/?via=${code}`;
const rate = (part: number, of: number) => (of > 0 ? `${Math.round((part / of) * 100)}%` : "—");

export function Creators() {
  return <Page page={PAGES.creators} show={{ links: <Links /> }} />;
}

function Links() {
  const [period, setPeriod] = useState<Period>("month");
  const [making, setMaking] = useState(false);
  const { data, error, loading, reload } = useLoad(() => adminGrowthApi.creators(period), [period]);
  const toast = useToast();
  const navigate = useNavigate();
  const all = data?.links ?? [];
  const add = (k: "visitors" | "signups" | "trials" | "paid") => all.reduce((n, l) => n + l[k], 0);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Choices label="Show" value={period} onChange={(v) => setPeriod(v as Period)} options={PERIODS} />
        <Btn tone="primary" onClick={() => setMaking(true)}><Plus className="h-4 w-4" aria-hidden /> New link</Btn>
      </div>
      {error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : !data ? (
        <Loading label="Loading the links…" />
      ) : (
        <div className={`space-y-4 transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading}>
          {all.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <Stat label="Visitors" value={num(add("visitors"))} />
              <Stat label="Signed up" value={num(add("signups"))} />
              <Stat label="Started the trial" value={num(add("trials"))} />
              <Stat label="Paid" value={num(add("paid"))} />
            </div>
          )}
          <Section title="Links">
            {all.length === 0 ? (
              <Empty>No links yet. Press “New link”, write the creator's name, and send them the link.</Empty>
            ) : (
              <DataTable<CreatorRow>
                rows={all}
                keyOf={(l) => l.code}
                what="links"
                onOpen={(l) => navigate(`/creators/${l.code}`)}
                cols={[
                  {
                    label: "Creator",
                    lead: true,
                    cell: (l) => (
                      <>
                        <span className="flex flex-wrap items-center gap-2">
                          <Link to={`/creators/${l.code}`} className="break-words font-semibold hover:underline">{l.name}</Link>
                          {!l.on && <Pill>Off</Pill>}
                        </span>
                        <CopyLink code={l.code} />
                      </>
                    ),
                  },
                  { label: "Visitors", right: true, cell: (l) => num(l.visitors) },
                  { label: "Signed up", right: true, cell: (l) => num(l.signups) },
                  { label: "Trial", right: true, cell: (l) => num(l.trials) },
                  { label: "Paid", right: true, cell: (l) => num(l.paid) },
                  { label: "Money", right: true, cell: (l) => (l.money.length ? sums(l.money) : "—") },
                ]}
              />
            )}
          </Section>
        </div>
      )}
      {making && (
        <LinkForm
          onClose={() => setMaking(false)}
          onDone={(l) => {
            toast.show(`Link for ${l.name} is ready.`);
            navigate(`/creators/${l.code}`);
          }}
        />
      )}
      {toast.node}
    </>
  );
}

/** One creator: the numbers, where the link was opened, and the people it brought. */
export function Creator() {
  const { code = "" } = useParams();
  const [period, setPeriod] = useState<Period>("all");
  const [panel, setPanel] = useState<null | "edit" | "off" | "delete">(null);
  const { data, error, loading, reload } = useLoad(() => adminGrowthApi.creator(code, period), [code, period]);
  const toast = useToast();
  const navigate = useNavigate();
  const l = data?.link;
  const page = PAGES.creators;
  const saved = (text: string) => {
    toast.show(text);
    reload();
  };

  return (
    <>
      <PageFrame
        icon={page.icon}
        back={{ to: "/creators", label: "Creator links" }}
        title={l?.name ?? code}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <CopyLink code={code} onHero />
            {l && !l.on && <Pill tone="warn">Off: nobody new is counted</Pill>}
          </div>
        }
        parts={[{ ...page.parts[0], what: l?.note || "Who came with this link, and what they did." }]}
        tab="links"
        onTab={() => {}}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Choices label="Show" value={period} onChange={(v) => setPeriod(v as Period)} options={PERIODS} />
          {l && (
            <div className="flex flex-wrap gap-2">
              <Btn onClick={() => setPanel("edit")}><Pencil className="h-4 w-4" aria-hidden /> Change</Btn>
              <Btn onClick={() => (l.on ? setPanel("off") : adminGrowthApi.change(code, { on: true }).then(() => saved("The link is on."), (e: Error) => toast.show(e.message)))}>
                <Power className="h-4 w-4" aria-hidden /> {l.on ? "Turn off" : "Turn on"}
              </Btn>
              <Btn onClick={() => setPanel("delete")}><Trash2 className="h-4 w-4" aria-hidden /> Delete</Btn>
            </div>
          )}
        </div>
        {error ? (
          <ErrorBox message={error} onRetry={reload} />
        ) : !data || !l ? (
          <Loading label="Loading the link…" />
        ) : (
          <div className={`space-y-4 transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading}>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
              <Stat label="Visitors" value={num(l.visitors)} sub="different people" />
              <Stat label="Signed up" value={num(l.signups)} sub={`${rate(l.signups, l.visitors)} of visitors`} />
              <Stat label="Started the trial" value={num(l.trials)} sub={`${rate(l.trials, l.signups)} of sign-ups`} />
              <Stat label="Paid" value={num(l.paid)} sub={`${rate(l.paid, l.signups)} of sign-ups`} />
              <Stat label="Money" value={l.money.length ? sums(l.money) : "—"} sub="real payments, refunds off" />
            </div>
            <Section title="Who signed up with it" sub="People who only looked have no name: they never told us who they are.">
              <DataTable<Brought>
                rows={data.people}
                keyOf={(p) => p.userId}
                empty="Nobody signed up with this link in this period."
                what="people"
                cols={[
                  {
                    label: "Who",
                    lead: true,
                    cell: (p) => (
                      <span className="flex flex-wrap items-center gap-2">
                        <Link to={`/users/${encodeURIComponent(p.userId)}`} className="break-words font-semibold hover:underline">{p.email}</Link>
                        {p.held && <Pill tone="warn">{p.held === "DEVICE" ? "Same device as another account" : "Many accounts on this connection"}</Pill>}
                      </span>
                    ),
                  },
                  { label: "Signed up", cell: (p) => fmtDate(p.joinedAt) },
                  { label: "Trial", cell: (p) => trialText(p) },
                  { label: "First paid", cell: (p) => (p.paidAt ? fmtDate(p.paidAt) : "Not yet") },
                  { label: "Paid so far", right: true, cell: (p) => (p.money.length ? sums(p.money) : "—") },
                  { label: "Plan now", cell: (p) => p.planName },
                  { label: "Country", cell: (p) => <CountryPill c={p.country} /> },
                ]}
              />
            </Section>
            <div className="grid gap-4 lg:grid-cols-2">
              <Section title="Visitors each day">
                <div className="p-4 sm:p-5">
                  {l.visitors > 0 ? <DayColumns byDay={data.visitorsByDay} what="daily visitors" /> : <Empty>No visitors in this period.</Empty>}
                </div>
              </Section>
              <Section title="Where they opened it">
                <div className="p-4 sm:p-5"><Bars data={data.opened} name={(k) => k} empty="No visitors in this period." /></div>
              </Section>
            </div>
          </div>
        )}
      </PageFrame>

      {panel === "edit" && l && <LinkForm link={l} onClose={() => setPanel(null)} onDone={() => { setPanel(null); saved("Saved."); }} />}
      {panel === "off" && (
        <Confirm
          title="Turn this link off?"
          body="It still opens the website, but nobody new is counted for it. The numbers so far stay, and people it already brought still count when they pay."
          confirmLabel="Turn off"
          onConfirm={() => adminGrowthApi.change(code, { on: false }).then(() => saved("The link is off."))}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === "delete" && (
        <Confirm
          title="Delete this link?"
          body="Only a link nobody has used can be deleted. If people came with it, turn it off instead, so its numbers stay."
          confirmLabel="Delete"
          danger
          onConfirm={() => adminGrowthApi.remove(code).then(() => navigate("/creators"))}
          onClose={() => setPanel(null)}
        />
      )}
      {toast.node}
    </>
  );
}

function trialText(p: Brought) {
  if (!p.trialStartedAt) return "Not started";
  const over = p.trialEndsAt && new Date(p.trialEndsAt).getTime() <= Date.now();
  return `${over ? "Ended" : "Ends"} ${fmtDay(p.trialEndsAt)}`;
}

/** The link as people see it, copied with a press. */
function CopyLink({ code, onHero }: { code: string; onHero?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title="Copy the link"
      onClick={(e) => {
        e.stopPropagation();
        void navigator.clipboard?.writeText(linkOf(code)).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }, () => undefined);
      }}
      className={`mt-0.5 inline-flex min-h-7 max-w-full items-center gap-1.5 text-left text-[13px] hover:underline ${onHero ? "px-hero__soft" : "text-muted-foreground"}`}
    >
      <span className="break-all">{SITE}/?via={code}</span>
      {copied ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden /> : <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden />}
      <span className="sr-only" aria-live="polite">{copied ? "Copied" : "Copy the link"}</span>
    </button>
  );
}

/** What the server makes of a name when the word is left empty (CreatorLinks.fromName). */
const fromName = (name: string) =>
  name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30).replace(/^-+|-+$/g, "");

function LinkForm({ link, onClose, onDone }: { link?: CreatorRow; onClose: () => void; onDone: (l: CreatorRow) => void }) {
  const [name, setName] = useState(link?.name ?? "");
  const [code, setCode] = useState<string | null>(null);
  const [note, setNote] = useState(link?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const word = link?.code ?? code ?? fromName(name);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      onDone(link ? await adminGrowthApi.change(link.code, { name, note }) : await adminGrowthApi.create({ name, code: word, note }));
    } catch (x) {
      setErr((x as Error).message);
      setBusy(false);
    }
  };

  return (
    <Dialog title={link ? "Change this link" : "New creator link"} onClose={busy ? () => {} : onClose}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Creator's name">
          <input className={inputCls} value={name} maxLength={80} autoFocus onChange={(e) => setName(e.target.value)} placeholder="Rahul Tech Talks" />
        </Field>
        {!link && (
          <Field label="Word in the link">
            <input
              className={inputCls}
              value={word}
              maxLength={30}
              autoCapitalize="none"
              spellCheck={false}
              onChange={(e) => setCode(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))}
              placeholder="rahul"
            />
          </Field>
        )}
        <p className="text-sm text-muted-foreground">
          The link: <b className="break-all font-semibold text-foreground">{SITE}/?via={word || "…"}</b>
          {!link && <span className="block text-xs">The word can't be changed later, so shared links keep working.</span>}
        </p>
        <Field label="Note (only admins see it)">
          <textarea className={inputCls} rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Where they post, what was agreed" />
        </Field>
        {err && <ErrorBox message={err} />}
        <div className="flex justify-end gap-2">
          <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
          <Btn tone="primary" type="submit" busy={busy} disabled={!name.trim() || word.length < 2}>{link ? "Save" : "Make the link"}</Btn>
        </div>
      </form>
    </Dialog>
  );
}
