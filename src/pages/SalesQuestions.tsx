import { useState } from "react";
import { Plus } from "lucide-react";

import { adminSalesApi, type Asked, type Mode, type Use } from "@/components/admin/api/adminSalesApi";
import { Btn, Confirm, Dialog, Empty, ErrorBox, fmtDay, fromNow, inputCls, Loading, useLoad, useToast } from "@/components/admin/kit";
import { Pill, Section } from "@/components/admin/primitives";
import { Choices } from "@/components/admin/strip";

/* WHAT IT DOESN'T KNOW, IT ASKS YOU. What you answer it keeps, and uses only where you let it. */

const EVERYONE = { value: "EVERYONE", label: "Everyone who asks" };
const INSIDE = { value: "INSIDE", label: "Nobody, only for its own thinking" };
const HEARS: Record<Use, string> = { EVERYONE: "Everyone may hear it", ONE: "Only this person", INSIDE: "Only for its thinking" };

/** "Asha Kulkarni", "Asha Kulkarni and Ravi Menon", "Asha Kulkarni and 3 more". */
const names = (p: Asked["people"]) => (p.length <= 2 ? p.map((x) => x.name).join(" and ") : `${p[0].name} and ${p.length - 1} more`);

export function AsksYou({ mode, say, onChange }: { mode: Mode; say: (m: string) => void; onChange: () => void }) {
  const { data, error, reload, setData } = useLoad(() => adminSalesApi.questions(), []);
  return (
    <Section title="It asks you" sub="Things it doesn't know. It asks each one once, keeps your answer and uses it from then on.">
      {error ? (
        <div className="p-4"><ErrorBox message={error} onRetry={reload} /></div>
      ) : !data ? (
        <Loading />
      ) : (
        <ul className="divide-y">
          {data.open.map((q) => (
            <Question
              key={q.question.id}
              q={q}
              mode={mode}
              onDone={(d, m) => {
                setData(d);
                say(m);
                onChange();
              }}
            />
          ))}
        </ul>
      )}
    </Section>
  );
}

function Question({ q, mode, onDone }: { q: Asked; mode: Mode; onDone: (d: Awaited<ReturnType<typeof adminSalesApi.questions>>, m: string) => void }) {
  const waits = q.people.length;
  const [text, setText] = useState("");
  const [use, setUse] = useState<Use>(waits ? "EVERYONE" : "INSIDE");
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const act = async (what: string, run: () => ReturnType<typeof adminSalesApi.questions>, done: string) => {
    setBusy(what);
    setFailed(null);
    try {
      onDone(await run(), done);
    } catch (e: any) {
      setFailed(e?.message || "That didn't work.");
      setBusy(null);
    }
  };
  const thanks = !waits ? "Kept. It uses this from now on." : use === "INSIDE" ? `Kept, only for its thinking. Write to ${names(q.people)} yourself, under Replies.` : `Kept. The answer to ${names(q.people)} is being written now${mode === "AUTO" ? " and goes out in a few minutes." : ": read it under Replies in a minute."}`;
  return (
    <li className="space-y-3 px-4 py-4 text-sm sm:px-5">
      <div>
        <p className="font-semibold">{q.question.question}</p>
        {q.question.why && <p className="mt-0.5 text-muted-foreground">{q.question.why}</p>}
        <p className="mt-0.5 text-xs text-muted-foreground">{waits ? `${names(q.people)} ${waits === 1 ? "waits" : "wait"} for this. Asked ${fromNow(q.question.askedAt)}` : `Asked ${fromNow(q.question.askedAt)}`}</p>
      </div>
      <textarea aria-label={`Your answer to: ${q.question.question}`} rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write it as you would tell a colleague" className={inputCls} />
      <Choices
        wrap
        label="Who may hear it"
        value={use}
        onChange={(v) => setUse(v as Use)}
        options={waits ? [EVERYONE, { value: "ONE", label: `Only ${names(q.people)}` }, INSIDE] : [INSIDE, EVERYONE]}
      />
      {failed && <ErrorBox message={failed} />}
      <div className="flex flex-wrap gap-2">
        <Btn tone="primary" busy={busy === "answer"} disabled={!text.trim() || busy !== null} onClick={() => act("answer", () => adminSalesApi.answerQuestion(q.question.id, text, use), thanks)}>Answer</Btn>
        <Btn busy={busy === "drop"} disabled={busy !== null} onClick={() => act("drop", () => adminSalesApi.dropQuestion(q.question.id), waits ? "It won't ask this again. Write to them yourself, under Replies." : "It goes on without it and won't ask this again.")}>Go on without me</Btn>
      </div>
    </li>
  );
}

/** Everything the owner told it, to read, change and take back. */
export function ToldIt() {
  const { data, error, reload, setData } = useLoad(() => adminSalesApi.questions(), []);
  const [edit, setEdit] = useState<Asked | "new" | null>(null);
  const [gone, setGone] = useState<Asked | null>(null);
  const toast = useToast();
  return (
    <Section
      title="What you told it"
      sub="Your answers to its questions, and anything else it should know: a rule for discounts, how you give invoices, which customers stay longest."
      action={<Btn onClick={() => setEdit("new")}><Plus className="h-3.5 w-3.5" aria-hidden /> Tell it something</Btn>}
    >
      {toast.node}
      {error ? (
        <div className="p-4"><ErrorBox message={error} onRetry={reload} /></div>
      ) : !data ? (
        <Loading />
      ) : data.told.length === 0 ? (
        <Empty>Nothing yet. When it doesn't know something, it asks you under Today.</Empty>
      ) : (
        <ul className="divide-y">
          {data.told.map((q) => (
            <li key={q.question.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3.5 text-sm sm:px-5">
              <div className="min-w-0 flex-1 basis-64">
                {q.question.question && <p className="text-muted-foreground">{q.question.question}</p>}
                <p className="whitespace-pre-line font-semibold [overflow-wrap:anywhere]">{q.question.answer}</p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {q.question.use && <Pill tone={q.question.use === "EVERYONE" ? "ok" : "muted"}>{q.question.use === "ONE" && q.people.length ? `Only ${names(q.people)}` : HEARS[q.question.use]}</Pill>}
                  {fmtDay(q.question.answeredAt)}
                </p>
              </div>
              <div className="flex gap-2">
                <Btn onClick={() => setEdit(q)}>Change</Btn>
                <Btn tone="danger" onClick={() => setGone(q)}>Delete</Btn>
              </div>
            </li>
          ))}
        </ul>
      )}
      {edit && (
        <Tell
          q={edit === "new" ? null : edit}
          onClose={() => setEdit(null)}
          onDone={(d) => {
            setData(d);
            toast.show("Saved. It counts from the next mail on.");
          }}
        />
      )}
      {gone && (
        <Confirm
          title="Delete this?"
          body={gone.question.question ? "It forgets the answer. When someone asks again, it asks you again." : "It forgets this."}
          confirmLabel="Delete"
          danger
          onClose={() => setGone(null)}
          onConfirm={async () => setData(await adminSalesApi.untell(gone.question.id))}
        />
      )}
    </Section>
  );
}

function Tell({ q, onClose, onDone }: { q: Asked | null; onClose: () => void; onDone: (d: Awaited<ReturnType<typeof adminSalesApi.questions>>) => void }) {
  const [text, setText] = useState(q?.question.answer ?? "");
  const [use, setUse] = useState<Use>(q?.question.use ?? "EVERYONE");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <Dialog title={q ? "Change what you told it" : "Tell it something"} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setFailed(null);
          try {
            onDone(await adminSalesApi.tell(q?.question.id ?? null, text, use));
            onClose();
          } catch (x: any) {
            setFailed(x?.message || "That didn't work.");
            setBusy(false);
          }
        }}
      >
        {q?.question.question && <p className="text-sm text-muted-foreground">{q.question.question}</p>}
        <textarea required aria-label="What it should know" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Like: we give 10% off the first three months when someone pays yearly." className={inputCls} />
        <Choices wrap label="Who may hear it" value={use} onChange={(v) => setUse(v as Use)} options={q && q.people.length > 0 ? [EVERYONE, { value: "ONE", label: `Only ${names(q.people)}` }, INSIDE] : [EVERYONE, INSIDE]} />
        {failed && <ErrorBox message={failed} />}
        <div className="flex justify-end gap-2"><Btn onClick={onClose}>Cancel</Btn><Btn type="submit" tone="primary" busy={busy} disabled={!text.trim()}>Save</Btn></div>
      </form>
    </Dialog>
  );
}
