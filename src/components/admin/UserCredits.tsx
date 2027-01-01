import { standsName } from "@/components/admin/plainNames";
import { useState } from "react";
import { Gift, MinusCircle, Undo2 } from "lucide-react";
import { Pill, Section } from "./primitives";
import {
  adminCreditsApi,
  fmtCredits,
  requestId,
  type AccountCredits,
  type ChargeRow,
  type LedgerLine,
  type TopUpRow,
} from "./api/adminCreditsApi";
import { Btn, DataTable, Dialog, Empty, ErrorBox, featureName, fmtDate, inputCls, Loading, useLoad, useToast, words } from "./kit";
import { Choices } from "./strip";

/* ONE ACCOUNT'S CREDITS, on the person's page: the balance on top, and under
   it one list at a time: what's left and when it expires, every top-up (refund
   through Razorpay or Stripe), every charge (refund one, or part of one), and
   every credit in and out. Giving and taking credits are beside the balance. Every action
   needs a note; the server records it with who did it. The user sees "by
   our team", never who. */

const TYPE_TONE: Record<string, "muted" | "ok" | "warn" | "bad" | "info"> = {
  GRANT: "ok",
  ADMIN_ADD: "ok",
  SPEND: "muted",
  REFUND: "info",
  EXPIRE: "warn",
  ADMIN_REMOVE: "bad",
  CLAWBACK: "bad",
};

const TYPE_NAME: Record<string, string> = {
  GRANT: "Added",
  ADMIN_ADD: "Given by us",
  SPEND: "Spent",
  REFUND: "Refunded",
  EXPIRE: "Expired",
  ADMIN_REMOVE: "Taken by us",
  CLAWBACK: "Taken back",
};

type Panel =
  | { kind: "grant" }
  | { kind: "remove" }
  | { kind: "charge"; c: ChargeRow }
  | { kind: "topup"; t: TopUpRow };

export function UserCredits({ userId }: { userId: string }) {
  const { data, error, loading, reload } = useLoad(() => adminCreditsApi.account(userId), [userId]);
  const [panel, setPanel] = useState<Panel | null>(null);
  const toast = useToast();

  const done = (msg: string) => {
    setPanel(null);
    toast.show(msg);
    reload();
  };

  return (
    <>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data && <Loading label="Loading their credits…" />}
      {data && <Body a={data} onPick={setPanel} />}
      {panel?.kind === "grant" && <Adjust userId={userId} give onClose={() => setPanel(null)} onDone={done} />}
      {panel?.kind === "remove" && <Adjust userId={userId} give={false} onClose={() => setPanel(null)} onDone={done} />}
      {panel?.kind === "charge" && <RefundCharge c={panel.c} onClose={() => setPanel(null)} onDone={done} />}
      {panel?.kind === "topup" && <RefundTopUp t={panel.t} onClose={() => setPanel(null)} onDone={done} />}
      {toast.node}
    </>
  );
}

/** A line's own name. AI help is named by the parts of the app it was for: "Autopilot hiring, ANIE chat". */
const lineName = (h: LedgerLine) => [...new Set(h.ai?.map((p) => p.feature))].join(", ") || featureName(h.feature ?? h.source);

/** What the AI did, and how much each thing took when the line knows it. */
function AiDid({ h }: { h: LedgerLine }) {
  const did = h.ai ?? [];
  if (did.length === 0) return <div className="mt-0.5 text-xs text-muted-foreground">An old line. What it was for wasn't saved then.</div>;
  const several = new Set(did.map((p) => p.feature)).size > 1;
  return (
    <div className="mt-0.5 text-xs text-muted-foreground">
      {h.aiOfTheDay && <div>What the AI did that day:</div>}
      <ul>
        {did.map((p) => (
          <li key={p.feature + p.doing}>
            {several ? `${p.feature}: ${p.doing.charAt(0).toLowerCase()}${p.doing.slice(1)}` : p.doing}
            {did.length > 1 && p.credits != null && `, ${fmtCredits(p.credits)}`}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Body({ a, onPick }: { a: AccountCredits; onPick: (p: Panel) => void }) {
  const lots = a.balance.lots.filter((l) => l.remaining > 0);
  const [show, setShow] = useState("left");
  return (
    <>
      <div className="px-card flex flex-wrap items-center gap-x-10 gap-y-4 p-4 sm:p-5">
        <div>
          <p className="text-sm text-muted-foreground">Credits left</p>
          <p className="text-3xl font-semibold tracking-[-0.03em]">{fmtCredits(a.balance.available)}</p>
        </div>
        {a.balance.debt > 0 && (
          <div>
            <p className="text-sm text-muted-foreground">Owed</p>
            <p className="text-3xl font-semibold tracking-[-0.03em] text-rose-700 dark:text-rose-300">{fmtCredits(a.balance.debt)}</p>
          </div>
        )}
        <p className="min-w-0 flex-1 basis-56 text-sm text-muted-foreground">
          Their plan gives {fmtCredits(a.plan.monthlyCredits)} a month, with {a.plan.includedMailboxes} mailbox
          {a.plan.includedMailboxes === 1 ? "" : "es"}.
          {a.balance.nextExpiry && <> {fmtCredits(a.balance.nextExpiryAmount)} run out on {fmtDate(a.balance.nextExpiry, false)}.</>}
        </p>
        <div className="flex flex-wrap gap-2">
          <Btn tone="primary" onClick={() => onPick({ kind: "grant" })}><Gift className="h-4 w-4" aria-hidden /> Give credits</Btn>
          <Btn tone="danger" onClick={() => onPick({ kind: "remove" })}><MinusCircle className="h-4 w-4" aria-hidden /> Remove</Btn>
        </div>
      </div>

      <Choices
        label="Show"
        value={show}
        onChange={setShow}
        options={[
          { value: "left", label: "What's left", n: lots.length },
          { value: "topups", label: "Top-ups they bought", n: a.topUps.length },
          { value: "spent", label: "What they spent on", n: a.charges.length },
          { value: "all", label: "Every credit in and out", n: a.history.length },
        ]}
      />

      {show === "left" && (
        <Section title="What's left">
          {lots.length === 0 ? (
            <Empty>No credits left.</Empty>
          ) : (
            <ul className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
              {lots.map((l) => (
                <li key={l.id} className="px-tile px-4 py-3 text-sm">
                  <div className="flex items-baseline justify-between gap-2">
                    <b className="font-semibold">{l.label || featureName(l.source)}</b>
                    <span className="text-muted-foreground">{fmtCredits(l.remaining)} of {fmtCredits(l.granted)}</span>
                  </div>
                  <span className="px-meter mt-2"><span style={{ width: `${l.granted > 0 ? Math.min(100, (l.remaining / l.granted) * 100) : 0}%` }} /></span>
                  {l.expiresAt && <p className="mt-1.5 text-xs text-muted-foreground">Until {fmtDate(l.expiresAt, false)}</p>}
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      {show === "topups" && (
        <Section title="Top-ups they bought">
          <DataTable
            rows={a.topUps}
            keyOf={(t) => t.id}
            empty="They haven't bought any."
            what="top-ups"
            cols={[
              {
                label: "Pack",
                lead: true,
                cell: (t) => (
                  <>
                    <span className="font-semibold">{t.packName}</span> <span className="text-muted-foreground">{fmtCredits(t.credits)} credits</span>
                    <div className="tech text-xs text-muted-foreground">{t.provider}</div>
                  </>
                ),
              },
              { label: "When", cell: (t) => fmtDate(t.paidAt ?? t.createdAt) },
              {
                label: "Paid",
                cell: (t) => (
                  <>
                    {t.amountShown}
                    {t.refundedMinor > 0 && (
                      <div className="text-xs text-muted-foreground">
                        {(t.refundedMinor / 100).toLocaleString()} {t.currency} refunded
                      </div>
                    )}
                  </>
                ),
              },
              {
                label: "Status",
                cell: (t) => (
                  <Pill tone={t.status === "PAID" ? "ok" : t.status === "DISPUTED" ? "bad" : t.status.includes("REFUNDED") ? "info" : "muted"}>
                    {standsName(t.status)}
                  </Pill>
                ),
              },
              {
                label: "Refund",
                right: true,
                cell: (t) =>
                  t.status === "PAID" || t.status === "PARTLY_REFUNDED" ? (
                    <Btn onClick={() => onPick({ kind: "topup", t })}><Undo2 className="h-4 w-4" aria-hidden /> Refund</Btn>
                  ) : (
                    "—"
                  ),
              },
            ]}
          />
        </Section>
      )}

      {show === "spent" && (
        <Section title="What they spent credits on" sub="The newest 100.">
          <DataTable
            rows={a.charges}
            keyOf={(c) => c.id}
            empty="Nothing yet."
            what="charges"
            cols={[
              {
                label: "What",
                lead: true,
                cell: (c) => (
                  <>
                    <span className="font-semibold">{featureName(c.feature)}{c.units > 1 ? ` × ${c.units}` : ""}</span>
                    {c.ref && <div className="tech break-all text-xs text-muted-foreground">{c.ref}</div>}
                  </>
                ),
              },
              { label: "When", cell: (c) => fmtDate(c.at) },
              { label: "Credits", right: true, cell: (c) => fmtCredits(c.credits) },
              { label: "Given back", right: true, cell: (c) => (c.refunded > 0 ? fmtCredits(c.refunded) : "—") },
              { label: "Refund", right: true, cell: (c) => (c.refunded < c.credits ? <Btn onClick={() => onPick({ kind: "charge", c })}>Refund</Btn> : "—") },
            ]}
          />
        </Section>
      )}

      {show === "all" && (
        <Section title="Every credit in and out" sub="The newest 100. AI help is added up by the hour.">
          <DataTable
            rows={a.history}
            keyOf={(h) => h.id}
            empty="Nothing yet."
            what="lines"
            cols={[
              {
                label: "What",
                lead: true,
                cell: (h) => (
                  <>
                    <span className="inline-flex flex-wrap items-center gap-2">
                      <Pill tone={TYPE_TONE[h.type] ?? "muted"}>{TYPE_NAME[h.type] ?? words(h.type)}</Pill>
                      <span className="font-medium">{lineName(h)}</span>
                    </span>
                    {h.feature === "AI_USAGE" && h.type === "SPEND" ? (
                      <AiDid h={h} />
                    ) : (
                      // A spent line's note only says its name again.
                      h.note && h.type !== "SPEND" && <div className="mt-0.5 text-xs text-muted-foreground">{h.note}</div>
                    )}
                    {h.actor && <div className="text-xs text-muted-foreground">by {h.actor}</div>}
                  </>
                ),
              },
              { label: "When", cell: (h) => fmtDate(h.at) },
              { label: "Credits", right: true, cell: (h) => `${h.amount > 0 ? "+" : ""}${fmtCredits(h.amount / 100)}` },
              { label: "Left after", right: true, cell: (h) => <span className="text-muted-foreground">{fmtCredits(h.balanceAfter / 100)}</span> },
            ]}
          />
        </Section>
      )}
    </>
  );
}

function Adjust({
  userId,
  give,
  onClose,
  onDone,
}: {
  userId: string;
  give: boolean;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [credits, setCredits] = useState("");
  const [days, setDays] = useState("30");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [id] = useState(requestId);

  const go = async () => {
    const n = Number(credits);
    if (!(n > 0)) return setErr("How many credits?");
    if (!note.trim()) return setErr("Add a note saying why.");
    setBusy(true);
    setErr(null);
    try {
      if (give) {
        const d = Math.floor(Number(days));
        if (!(d >= 1 && d <= 730)) throw new Error("Credits last 1 to 730 days.");
        const r = await adminCreditsApi.grant(userId, n, d, note.trim(), id);
        onDone(r.given ? `Gave ${fmtCredits(n)} credits.` : "Already given (same click).");
      } else {
        const r = await adminCreditsApi.remove(userId, n, note.trim());
        onDone(`Removed ${fmtCredits(r.removed)} credits.`);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title={give ? "Give credits" : "Remove credits"} onClose={busy ? () => {} : onClose}>
      <div className="space-y-3 text-sm">
        <label className="grid content-start gap-1">
          <span className="font-medium">Credits</span>
          <input className={inputCls} type="number" min={0.01} step={0.01} value={credits} onChange={(e) => setCredits(e.target.value)} autoFocus />
        </label>
        {give && (
          <label className="grid content-start gap-1">
            <span className="font-medium">They last (days)</span>
            <input className={inputCls} type="number" min={1} max={730} value={days} onChange={(e) => setDays(e.target.value)} />
          </label>
        )}
        <label className="grid content-start gap-1">
          <span className="font-medium">Why</span>
          <input className={inputCls} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder={give ? "Goodwill for the outage on 3 Dec" : "Given by mistake"} />
        </label>
        <p className="text-xs text-muted-foreground">
          {give
            ? "Used before top-ups, like plan credits. The user sees them as from our team."
            : "Taken from what's left, never below zero. Nothing they already spent becomes owed."}
        </p>
        {err && <ErrorBox message={err} />}
        <div className="flex justify-end gap-2">
          <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
          <Btn tone={give ? "primary" : "danger"} onClick={go} busy={busy}>
            {give ? "Give" : "Remove"}
          </Btn>
        </div>
      </div>
    </Dialog>
  );
}

function RefundCharge({ c, onClose, onDone }: { c: ChargeRow; onClose: () => void; onDone: (msg: string) => void }) {
  const [units, setUnits] = useState("0");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    const u = Math.floor(Number(units));
    if (!(u >= 0 && u <= c.units)) return setErr(`0 (all) to ${c.units}.`);
    if (!reason.trim()) return setErr("Add a reason.");
    setBusy(true);
    setErr(null);
    try {
      const r = await adminCreditsApi.refundCharge(c.id, u, reason.trim());
      onDone(r.refunded > 0 ? `Refunded ${fmtCredits(r.refunded)} credits.` : "Nothing left to refund.");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog title={`Refund ${featureName(c.feature)}`} onClose={busy ? () => {} : onClose}>
      <div className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          Charged {fmtCredits(c.credits)} credits for {c.units}; {fmtCredits(c.refunded)} already back. Credits go back to the
          lots they came from; a share whose lot has expired expires again, so a refund never makes fresh credits.
        </p>
        {c.units > 1 && (
          <label className="grid content-start gap-1">
            <span className="font-medium">Units to refund (0 = all that's left)</span>
            <input className={inputCls} type="number" min={0} max={c.units} value={units} onChange={(e) => setUnits(e.target.value)} />
          </label>
        )}
        <label className="grid content-start gap-1">
          <span className="font-medium">Reason</span>
          <input className={inputCls} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="Search returned nothing useful" />
        </label>
        {err && <ErrorBox message={err} />}
        <div className="flex justify-end gap-2">
          <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
          <Btn tone="primary" onClick={go} busy={busy}>Refund</Btn>
        </div>
      </div>
    </Dialog>
  );
}

function RefundTopUp({ t, onClose, onDone }: { t: TopUpRow; onClose: () => void; onDone: (msg: string) => void }) {
  const [unusedOnly, setUnusedOnly] = useState(true);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [late, setLate] = useState(false);
  const days = daysSince(t.paidAt);
  const pastWindow = days != null && days > REFUND_WINDOW_DAYS;
  const go = async () => {
    if (!note.trim()) return setErr("Add a note saying why.");
    if (pastWindow && !late) return setErr(`Tick "Refund anyway" to refund after ${REFUND_WINDOW_DAYS} days.`);
    setBusy(true);
    setErr(null);
    try {
      const r = await adminCreditsApi.refundTopUp(t.id, unusedOnly, note.trim(), late);
      onDone(`Refunded ${r.refund.amountShown}; ${fmtCredits(r.refund.creditsTaken)} credits taken back.`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog title={`Refund ${t.packName} (${t.amountShown})`} onClose={busy ? () => {} : onClose}>
      <div className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          The money goes back through {t.provider === "RAZORPAY" ? "Razorpay" : "Stripe"} to the card or account that paid.
        </p>
        <label className="flex items-start gap-2">
          <input type="radio" checked={unusedOnly} onChange={() => setUnusedOnly(true)} className="mt-1" />
          <span>
            <b>Only what's unused.</b> Refund the share of the price their unspent credits from it are worth, and take those
            credits back. Nothing is owed.
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input type="radio" checked={!unusedOnly} onChange={() => setUnusedOnly(false)} className="mt-1" />
          <span>
            <b>All of it.</b> Refund everything not yet refunded and take all its credits back; what they already spent
            becomes owed, and blocks spending until it's paid off.
          </span>
        </label>
        <label className="grid content-start gap-1">
          <span className="font-medium">Why</span>
          <input className={inputCls} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Bought twice by mistake" />
        </label>
        {pastWindow && (
          <label className="flex items-start gap-2 px-note px-3 py-2" data-refund-late>
            <input type="checkbox" className="mt-0.5" checked={late} onChange={(e) => setLate(e.target.checked)} />
            <span>
              Paid {days} days ago, past the {REFUND_WINDOW_DAYS}-day refund window in our Refunds policy.{" "}
              <b>Refund anyway</b>
            </span>
          </label>
        )}
        {err && <ErrorBox message={err} />}
        <div className="flex justify-end gap-2">
          <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
          <Btn tone="danger" onClick={go} busy={busy}>Refund</Btn>
        </div>
      </div>
    </Dialog>
  );
}

/** Refunds are for the first 7 days after paying (the Refunds policy); after that the admin says so. */
export const REFUND_WINDOW_DAYS = 7;

/** Whole days since an ISO time, or null when there is none. */
export function daysSince(iso: string | null | undefined, now: number = Date.now()): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.floor((now - t) / 86_400_000);
}
