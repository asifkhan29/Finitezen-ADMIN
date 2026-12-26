import { useState } from "react";
import { Link } from "react-router-dom";
import { Pill, Section, Stat } from "@/components/admin/primitives";
import { Btn, Confirm, DataTable, Empty, ErrorBox, fmtDate, inputCls, Loading, num, useLoad, useToast } from "@/components/admin/kit";
import { Choices } from "@/components/admin/strip";
import { Switch } from "@/components/ui/switch";
import {
  adminReferralsApi,
  type HeldAccount,
  type ReferralRow,
  type ReferralSettings,
} from "@/components/admin/api/adminReferralsApi";

/* REFER AND EARN (Credits, Refer and earn): the switch, the numbers, who invited whom, and the new
   accounts that got no free credits because their device or connection had
   enough of them. Saved on the server; everyone sees it within ten seconds. */

type NumberKey = "credits" | "maxPeople" | "days" | "freePerDevice" | "freePerNetwork";

const REFER_FIELDS: { key: NumberKey; label: string; help: string; max: number }[] = [
  { key: "credits", label: "Credits for each friend", help: "Given after the friend finishes their profile and their free trial (the profile bonus) and has used FiniteZen.", max: 10_000 },
  { key: "maxPeople", label: "Friends per person", help: "After this many, more friends give nothing.", max: 1_000 },
  { key: "days", label: "Days the credits last", help: "0 = they don't run out.", max: 3_650 },
];

const LIMIT_FIELDS: typeof REFER_FIELDS = [
  { key: "freePerDevice", label: "Free accounts per device", help: "New accounts on one device that get free credits. 0 = no limit.", max: 1_000 },
  {
    key: "freePerNetwork",
    label: "Free accounts per internet connection",
    help: "The same, for one internet address in 30 days. An office or a college shares one, so keep it higher. 0 = no limit.",
    max: 1_000,
  },
];

const STATE: Record<ReferralRow["state"], { label: string; tone: "ok" | "warn" | "muted" }> = {
  REWARDED: { label: "Joined, credits given", tone: "ok" },
  WAITING: { label: "Waiting", tone: "warn" },
  NOT_COUNTED: { label: "Not counted", tone: "muted" },
};

export function Referrals() {
  const { data, error, loading, reload, setData } = useLoad(() => adminReferralsApi.page());
  const [giving, setGiving] = useState<HeldAccount | null>(null);
  const [show, setShow] = useState("invites");
  const toast = useToast();

  if (loading && !data) return <Loading label="Loading invites…" />;
  if (error && !data) return <ErrorBox message={`Couldn't load this page. ${error}`} onRetry={reload} />;
  if (!data) return null;

  return (
    <>
      <Choices
        label="Show"
        value={show}
        onChange={setShow}
        options={[
          { value: "invites", label: "Invites" },
          { value: "held", label: "Held back", n: data.held.length },
          { value: "settings", label: "Settings" },
        ]}
      />

      {show === "invites" && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Stat label="Friends joined" value={num(data.referrals.rewarded)} />
            <Stat label="Credits given" value={num(data.referrals.creditsGiven)} />
            <Stat label="Waiting" value={num(data.referrals.waiting)} />
            <Stat label="Not counted" value={num(data.referrals.notCounted)} />
          </div>
          <Section title="Latest invites">
            <DataTable
              rows={data.referrals.latest}
              keyOf={(r) => r.friendId}
              empty="Nobody has joined with a link yet."
              what="invites"
              cols={[
                { label: "Friend", lead: true, cell: (r) => <Link className="break-words font-semibold hover:underline" to={`/users/${encodeURIComponent(r.friendId)}`}>{r.friend}</Link> },
                { label: "Invited by", cell: (r) => <Link className="break-words hover:underline" to={`/users/${encodeURIComponent(r.inviterId)}`}>{r.inviter}</Link> },
                {
                  label: "Result",
                  cell: (r) => (
                    <>
                      <Pill tone={STATE[r.state].tone}>{STATE[r.state].label}</Pill>
                      {r.note && <span className="mt-1 block text-xs text-muted-foreground">{r.note}</span>}
                    </>
                  ),
                },
                { label: "Credits", right: true, cell: (r) => (r.credits ? num(r.credits) : "—") },
                { label: "When", cell: (r) => <span className="whitespace-nowrap">{fmtDate(r.at)}</span> },
              ]}
            />
          </Section>
        </>
      )}

      {show === "held" && (
        <Section title="New accounts without free credits" sub="Their device or internet connection already had enough free accounts.">
          {data.held.length === 0 ? (
            <Empty>None. No device or connection has gone over the limit.</Empty>
          ) : (
            <ul className="divide-y">
              {data.held.map((h) => (
                <li key={h.userId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5" data-held={h.userId}>
                  <div className="min-w-0 flex-1 basis-56">
                    <Link className="break-words font-semibold hover:underline" to={`/users/${encodeURIComponent(h.userId)}`}>
                      {h.email}
                    </Link>
                    <p className="mt-0.5 break-words text-[13px] text-muted-foreground">
                      {h.why === "DEVICE" ? "Same device" : "Same internet connection"}
                      {h.others.length > 0 ? ` as ${h.others.join(", ")}` : " as other accounts"}
                      {h.at ? `, ${fmtDate(h.at)}` : ""}
                    </p>
                  </div>
                  <Btn onClick={() => setGiving(h)}>Give free credits</Btn>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      {show === "settings" && (
        <SettingsForm
          s={data.settings}
          onSaved={(settings) => {
            setData({ ...data, settings });
            toast.show("Saved.");
          }}
        />
      )}

      {giving && (
        <Confirm
          title={`Give ${giving.email} the free credits?`}
          body="They get the Free plan's monthly credits, and the profile bonus once their profile is complete, like any new account."
          confirmLabel="Give them"
          onConfirm={() =>
            adminReferralsApi.release(giving.userId).then(() => {
              setData({ ...data, held: data.held.filter((h) => h.userId !== giving.userId) });
              toast.show("Free credits given.");
            })
          }
          onClose={() => setGiving(null)}
        />
      )}
      {toast.node}
    </>
  );
}

function SettingsForm({ s, onSaved }: { s: ReferralSettings; onSaved: (s: ReferralSettings) => void }) {
  const [form, setForm] = useState(s);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(s);

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const saved = await adminReferralsApi.save(form);
      setForm(saved);
      onSaved(saved);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const field = (f: (typeof REFER_FIELDS)[number]) => (
    <label key={f.key} className="grid content-start gap-1.5 text-sm">
      <span className="font-medium">{f.label}</span>
      <input
        className={inputCls}
        type="number"
        min={0}
        max={f.max}
        value={form[f.key]}
        data-setting={f.key}
        onChange={(e) => setForm({ ...form, [f.key]: Math.min(f.max, Math.max(0, Math.floor(Number(e.target.value) || 0))) })}
      />
      <span className="block text-xs text-muted-foreground">{f.help}</span>
    </label>
  );

  return (
    <Section title="Refer and earn settings">
      <div className="space-y-6 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1 basis-60">
            <label htmlFor="refer-on" className="font-semibold">Refer and earn is {form.on ? "on" : "off"}</label>
            <p className="text-sm text-muted-foreground">
              Turned off, links disappear and nobody new counts. Credits already given stay.
              {form.on !== s.on && <b className="font-semibold text-foreground"> Not saved yet.</b>}
            </p>
          </div>
          <Switch id="refer-on" checked={form.on} data-setting="on" onCheckedChange={(on) => setForm({ ...form, on })} />
        </div>
        <div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{REFER_FIELDS.map(field)}</div>
          <p className="mt-3 text-[13px] text-muted-foreground">
            One person can earn up to {num(form.credits * form.maxPeople)} credits. A change counts for friends who join from
            now on.
          </p>
        </div>
        <div className="border-t pt-5">
          <h3 className="font-semibold">One person, many accounts</h3>
          <p className="mb-4 mt-0.5 text-[13px] text-muted-foreground">
            Past these limits a new account still works, but starts without free credits. People who paid are never held.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{LIMIT_FIELDS.map(field)}</div>
        </div>
        {err && <ErrorBox message={err} />}
        <div className="flex gap-2">
          <Btn tone="primary" onClick={save} busy={busy} disabled={!dirty}>
            Save settings
          </Btn>
          {dirty && <Btn onClick={() => setForm(s)}>Undo</Btn>}
        </div>
      </div>
    </Section>
  );
}
