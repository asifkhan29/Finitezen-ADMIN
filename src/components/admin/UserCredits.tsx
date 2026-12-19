import { useState } from "react";
import { ChevronDown, Gift, MinusCircle, Undo2 } from "lucide-react";
import { Pill, Section, Td, Th } from "./primitives";
import {
  adminCreditsApi,
  fmtCredits,
  requestId,
  type AccountCredits,
  type ChargeRow,
  type TopUpRow,
} from "./api/adminCreditsApi";
import { Btn, Dialog, ErrorBox, featureName, fmtDate, inputCls, useLoad, useToast, words } from "./kit";

/* ONE ACCOUNT'S CREDITS, on the user's page: what's left and when it
   expires, every charge (refund one, or part of one), every top-up (refund
   through Razorpay or Stripe), and giving or taking credits. Every action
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
    <Section
      title="Credits"
      action={
        <div className="flex gap-2">
          <Btn onClick={() => setPanel({ kind: "grant" })}>
            <Gift className="h-3.5 w-3.5" /> Give
          </Btn>
          <Btn tone="danger" onClick={() => setPanel({ kind: "remove" })}>
            <MinusCircle className="h-3.5 w-3.5" /> Remove
          </Btn>
        </div>
      }
    >
      <div className="space-y-4 p-4 text-sm">
        {error && <ErrorBox message={error} onRetry={reload} />}
        {loading && !data && <p className="text-muted-foreground">Loading…</p>}
        {data && <Body a={data} onPick={setPanel} />}
      </div>
      {panel?.kind === "grant" && <Adjust userId={userId} give onClose={() => setPanel(null)} onDone={done} />}
      {panel?.kind === "remove" && <Adjust userId={userId} give={false} onClose={() => setPanel(null)} onDone={done} />}
      {panel?.kind === "charge" && <RefundCharge c={panel.c} onClose={() => setPanel(null)} onDone={done} />}
      {panel?.kind === "topup" && <RefundTopUp t={panel.t} onClose={() => setPanel(null)} onDone={done} />}
      {toast.node}
    </Section>
  );
}

function Body({ a, onPick }: { a: AccountCredits; onPick: (p: Panel) => void }) {
  const lots = a.balance.lots.filter((l) => l.remaining > 0);
  const [history, setHistory] = useState(false);
  return (
    <>
      <div className="flex flex-wrap items-end gap-6">
        <div>
          <p className="text-xs text-muted-foreground">Balance</p>
          <p className="text-2xl font-semibold tabular-nums">{fmtCredits(a.balance.available)}</p>
        </div>
        {a.balance.debt > 0 && (
          <div>
            <p className="text-xs text-muted-foreground">Owed</p>
            <p className="text-2xl font-semibold tabular-nums text-red-600 dark:text-red-400">{fmtCredits(a.balance.debt)}</p>
          </div>
        )}
        <div className="text-xs text-muted-foreground">
          Plan gives {fmtCredits(a.plan.monthlyCredits)} a month, {a.plan.includedMailboxes} mailbox
          {a.plan.includedMailboxes === 1 ? "" : "es"} included
          {a.balance.nextExpiry && (
            <>
              <br />
              {fmtCredits(a.balance.nextExpiryAmount)} expire {fmtDate(a.balance.nextExpiry)}
            </>
          )}
        </div>
      </div>

      {lots.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {lots.map((l) => (
            <span key={l.id} className="rounded-lg border px-2.5 py-1.5 text-xs">
              <b>{l.label || featureName(l.source)}</b> {fmtCredits(l.remaining)}/{fmtCredits(l.granted)}
              {l.expiresAt && <span className="text-muted-foreground"> · until {fmtDate(l.expiresAt, false)}</span>}
            </span>
          ))}
        </div>
      )}

      {a.topUps.length > 0 && (
        <div>
          <p className="mb-1 text-sm font-semibold">Top-ups</p>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b text-left">
                  <Th>When</Th>
                  <Th>Pack</Th>
                  <Th>Paid</Th>
                  <Th>Status</Th>
                  <Th> </Th>
                </tr>
              </thead>
              <tbody>
                {a.topUps.map((t) => (
                  <tr key={t.id} className="border-b last:border-0">
                    <Td>{fmtDate(t.paidAt ?? t.createdAt)}</Td>
                    <Td>
                      {t.packName} · {fmtCredits(t.credits)} credits
                      <div className="tech text-xs text-muted-foreground">{t.provider}</div>
                    </Td>
                    <Td>
                      {t.amountShown}
                      {t.refundedMinor > 0 && (
                        <div className="text-xs text-muted-foreground">
                          {(t.refundedMinor / 100).toLocaleString()} {t.currency} refunded
                        </div>
                      )}
                    </Td>
                    <Td>
                      <Pill tone={t.status === "PAID" ? "ok" : t.status === "DISPUTED" ? "bad" : t.status.includes("REFUNDED") ? "info" : "muted"}>
                        {words(t.status)}
                      </Pill>
                    </Td>
                    <Td className="text-right">
                      {(t.status === "PAID" || t.status === "PARTLY_REFUNDED") && (
                        <Btn onClick={() => onPick({ kind: "topup", t })}>
                          <Undo2 className="h-3.5 w-3.5" /> Refund
                        </Btn>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setHistory((v) => !v)}
        aria-expanded={history}
        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
      >
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${history ? "rotate-180" : ""}`} />
        {history ? "Hide what they spent credits on" : `What they spent credits on (${a.charges.length})`}
      </button>

      {history && (
      <>
      <div>
        <p className="mb-1 text-sm font-semibold">Spent on (newest 100)</p>
        {a.charges.length === 0 ? (
          <p className="text-muted-foreground">None yet.</p>
        ) : (
          <div className="max-h-80 overflow-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b text-left">
                  <Th>When</Th>
                  <Th>What</Th>
                  <Th className="text-right">Credits</Th>
                  <Th className="text-right">Refunded</Th>
                  <Th> </Th>
                </tr>
              </thead>
              <tbody>
                {a.charges.map((c) => (
                  <tr key={c.id} className="border-b last:border-0">
                    <Td>{fmtDate(c.at)}</Td>
                    <Td>
                      {featureName(c.feature)}
                      {c.units > 1 ? ` × ${c.units}` : ""}
                      {c.ref && <div className="tech truncate text-xs text-muted-foreground" title={c.ref}>{c.ref}</div>}
                    </Td>
                    <Td className="text-right tabular-nums">{fmtCredits(c.credits)}</Td>
                    <Td className="text-right tabular-nums">{c.refunded > 0 ? fmtCredits(c.refunded) : ""}</Td>
                    <Td className="text-right">
                      {c.refunded < c.credits && (
                        <Btn onClick={() => onPick({ kind: "charge", c })}>Refund</Btn>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div>
        <p className="mb-1 text-sm font-semibold">Every credit in and out (newest 100)</p>
        <div className="max-h-72 overflow-auto">
          <table className="w-full">
            <tbody>
              {a.history.map((h) => (
                <tr key={h.id} className="border-b last:border-0">
                  <Td className="whitespace-nowrap">{fmtDate(h.at)}</Td>
                  <Td>
                    <Pill tone={TYPE_TONE[h.type] ?? "muted"}>{TYPE_NAME[h.type] ?? words(h.type)}</Pill>
                  </Td>
                  <Td>
                    {featureName(h.feature ?? h.source)}
                    {h.note && <div className="text-xs text-muted-foreground">{h.note}</div>}
                    {h.actor && <div className="text-xs text-muted-foreground">by {h.actor}</div>}
                  </Td>
                  <Td className="text-right tabular-nums">
                    {h.amount > 0 ? "+" : ""}
                    {fmtCredits(h.amount / 100)}
                  </Td>
                  <Td className="text-right tabular-nums text-muted-foreground">{fmtCredits(h.balanceAfter / 100)}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </>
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
        <label className="block space-y-1">
          <span className="font-medium">Credits</span>
          <input className={inputCls} type="number" min={0.01} step={0.01} value={credits} onChange={(e) => setCredits(e.target.value)} autoFocus />
        </label>
        {give && (
          <label className="block space-y-1">
            <span className="font-medium">They last (days)</span>
            <input className={inputCls} type="number" min={1} max={730} value={days} onChange={(e) => setDays(e.target.value)} />
          </label>
        )}
        <label className="block space-y-1">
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
    <Dialog title={`Refund ${c.feature}`} onClose={busy ? () => {} : onClose}>
      <div className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          Charged {fmtCredits(c.credits)} credits for {c.units}; {fmtCredits(c.refunded)} already back. Credits go back to the
          lots they came from; a share whose lot has expired expires again, so a refund never makes fresh credits.
        </p>
        {c.units > 1 && (
          <label className="block space-y-1">
            <span className="font-medium">Units to refund (0 = all that's left)</span>
            <input className={inputCls} type="number" min={0} max={c.units} value={units} onChange={(e) => setUnits(e.target.value)} />
          </label>
        )}
        <label className="block space-y-1">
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
  const go = async () => {
    if (!note.trim()) return setErr("Add a note saying why.");
    setBusy(true);
    setErr(null);
    try {
      const r = await adminCreditsApi.refundTopUp(t.id, unusedOnly, note.trim());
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
        <label className="block space-y-1">
          <span className="font-medium">Why</span>
          <input className={inputCls} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Bought twice by mistake" />
        </label>
        {err && <ErrorBox message={err} />}
        <div className="flex justify-end gap-2">
          <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
          <Btn tone="danger" onClick={go} busy={busy}>Refund</Btn>
        </div>
      </div>
    </Dialog>
  );
}
