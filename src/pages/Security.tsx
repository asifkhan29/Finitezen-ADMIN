import { useMemo, useState } from "react";
import { Check, Copy, ShieldAlert, ShieldCheck, Smartphone } from "lucide-react";
import { Field, Pill, Section } from "@/components/admin/primitives";
import { adminApi, type PanelEvent, type PanelSecurity } from "@/components/admin/api/adminApi";
import { Btn, Confirm, DataTable, ErrorBox, fmtDate, inputCls, Loading, num, useLoad, useToast } from "@/components/admin/kit";
import { Explain } from "@/components/admin/guide";
import { Page } from "@/components/admin/page";
import { PAGES } from "@/components/admin/pages";
import { qrSquares } from "@/lib/qr";
import { device } from "./SignIns";

/** The panel's own safety: who is in it, who tried, and the second step at sign-in. */
export function Security() {
  const { data, error, loading, reload } = useLoad(() => adminApi.security(), []);
  const toast = useToast();

  const show = (part: (d: PanelSecurity) => React.ReactNode) => (
    <>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data ? part(data) : loading && <Loading />}
    </>
  );

  return (
    <>
      <Page
        page={PAGES.security}
        marks={data && !data.secondStepOn ? { step: { n: "Off" } } : undefined}
        show={{
          signins: show((d) => <WhoSignedIn d={d} onChange={reload} say={toast.show} />),
          step: show((d) => <SecondStep d={d} onChange={reload} say={toast.show} />),
        }}
      />
      {toast.node}
    </>
  );
}

type PartProps = { d: PanelSecurity; onChange: () => void; say: (text: string) => void };

// ── who signed in ───────────────────────────────────────────────────────

const WHAT: Record<string, { label: string; tone: "ok" | "bad" | "info" | "warn" }> = {
  ADMIN_SIGN_IN: { label: "Signed in", tone: "ok" },
  ADMIN_SIGN_OUT_OTHERS: { label: "Signed out everywhere else", tone: "info" },
  ADMIN_SECOND_STEP_ON: { label: "Second step turned on", tone: "info" },
  ADMIN_SECOND_STEP_OFF: { label: "Second step turned off", tone: "warn" },
};

function WhatHappened({ e }: { e: PanelEvent }) {
  if (e.what === "ADMIN_SIGN_IN_FAILED") return <Pill tone="bad">{e.wrong === "CODE" ? "Right password, wrong code" : "Wrong name or password"}</Pill>;
  const w = WHAT[e.what];
  return <Pill tone={w?.tone ?? "info"}>{w?.label ?? e.what}</Pill>;
}

function WhoSignedIn({ d, onChange, say }: PartProps) {
  const [asking, setAsking] = useState(false);
  const others = d.sessions.filter((s) => !s.thisOne).length;
  return (
    <>
      <Section
        title="In the panel now"
        sub={`A sign-in ends after ${d.idleMinutes} minutes unused, and after ${d.mostHours} hours in any case.`}
        action={others > 0 && <Btn tone="danger" onClick={() => setAsking(true)}>Sign out everywhere else</Btn>}
      >
        <ul className="divide-y" data-panel-sessions>
          {d.sessions.map((s, i) => (
            <li key={`${s.signedInAt}-${i}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3.5 text-sm sm:px-5">
              <span className="flex min-w-0 flex-1 basis-52 flex-wrap items-center gap-2 font-semibold">
                {device(s.userAgent)} {s.thisOne && <Pill tone="ok">You, here</Pill>}
              </span>
              <span className="text-muted-foreground">{s.ip || "Address unknown"}</span>
              <span className="text-muted-foreground">Since {fmtDate(s.signedInAt)}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        title="Sign-ins and tries"
        sub={d.wrongLastDay > 0 ? `${num(d.wrongLastDay)} wrong ${d.wrongLastDay === 1 ? "try" : "tries"} in the last 24 hours. The newest 100 of everything:` : "No wrong tries in the last 24 hours. The newest 100 of everything:"}
      >
        <DataTable
          rows={d.events}
          keyOf={(e, i) => `${e.at}-${i}`}
          empty="Nothing yet. Sign-ins are listed from now on."
          what="lines"
          cols={[
            { label: "What", lead: true, cell: (e) => <WhatHappened e={e} /> },
            { label: "When", cell: (e) => fmtDate(e.at) },
            { label: "Device", cell: (e) => (e.userAgent ? <span title={e.userAgent}>{device(e.userAgent)}</span> : "—") },
            { label: "Address", cell: (e) => e.ip || "—" },
          ]}
        />
      </Section>

      {asking && (
        <Confirm
          title="Sign out everywhere else?"
          body={`${others === 1 ? "The other sign-in ends" : `The ${others} other sign-ins end`} at once. You stay signed in here.`}
          confirmLabel="Sign them out"
          danger
          onConfirm={async () => {
            await adminApi.signOutOthers();
            say("Signed out everywhere else.");
            onChange();
          }}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}

// ── the second step ─────────────────────────────────────────────────────

function SecondStep({ d, onChange, say }: PartProps) {
  const [setup, setSetup] = useState<{ key: string; link: string } | null>(null);
  const [turningOff, setTurningOff] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const start = async () => {
    setBusy(true);
    setErr("");
    try {
      setSetup(await adminApi.startSecondStep());
    } catch (e: any) {
      setErr(e?.message || "That didn't work.");
    } finally {
      setBusy(false);
    }
  };

  const off = async (code: string) => {
    await adminApi.endSecondStep(code);
    setTurningOff(false);
    say("The second step is off.");
    onChange();
  };

  if (setup && !d.secondStepOn) {
    return (
      <SetUp
        setup={setup}
        onCancel={() => setSetup(null)}
        onDone={() => {
          setSetup(null);
          say("The second step is on.");
          onChange();
        }}
      />
    );
  }

  return (
    <>
      <section className="px-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6" data-second-step={d.secondStepOn ? "on" : "off"}>
        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${d.secondStepOn ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-amber-500/15 text-amber-700 dark:text-amber-300"}`}>
          {d.secondStepOn ? <ShieldCheck className="h-6 w-6" aria-hidden /> : <ShieldAlert className="h-6 w-6" aria-hidden />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">{d.secondStepOn ? "The second step is on" : "The second step is off"}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {d.secondStepOn
              ? `After the password, this panel asks for a code from your phone.${d.secondStepSince ? ` On since ${fmtDate(d.secondStepSince, false)}.` : ""}`
              : "Anyone who learns the password can get in. With it on, they also need your phone."}
          </p>
        </div>
        {d.secondStepOn ? (
          !turningOff && <Btn onClick={() => setTurningOff(true)}>Turn it off</Btn>
        ) : (
          <Btn tone="primary" busy={busy} onClick={start} className="!min-h-11">Turn it on</Btn>
        )}
      </section>
      {err && <ErrorBox message={err} />}

      {d.secondStepOn && !d.secondStepAsked && (
        <p className="px-tile px-4 py-3 text-sm" role="status">
          The server&apos;s setting has it switched off, so no code is asked for now. New phone? Turn it off here, turn it on again with the new
          phone, then take that setting away.
        </p>
      )}

      {turningOff && (
        <Section title="Turn off the second step">
          <CodeForm
            label={d.secondStepAsked ? "The code your authenticator app shows now" : undefined}
            action="Turn it off"
            danger
            onSubmit={off}
            onCancel={() => setTurningOff(false)}
          />
        </Section>
      )}

      <Explain title="If you lose the phone">
        <p>You aren&apos;t locked out. Set APP_ADMIN_SECOND_STEP=false on the server and restart it: the password alone works again.</p>
        <p>Then turn the second step off and on here with the new phone, and take the setting away.</p>
      </Explain>
    </>
  );
}

function SetUp({ setup, onDone, onCancel }: { setup: { key: string; link: string }; onDone: () => void; onCancel: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(setup.key);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* no clipboard here: the key can still be typed */
    }
  };
  return (
    <Section title="Turn on the second step" sub="It is on only after the last step here, so nothing can lock you out.">
      <ol className="divide-y">
        <Step n={1} title="Open an authenticator app on your phone">
          <p>Google Authenticator, Microsoft Authenticator, Authy or 1Password. Any of them works.</p>
        </Step>
        <Step n={2} title="Scan this with the app">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <Qr text={setup.link} />
            <div className="min-w-0 space-y-2">
              <p>Can&apos;t scan? Choose “Enter a setup key” in the app and type this:</p>
              <p className="flex flex-wrap items-center gap-2">
                <code className="select-all break-words font-mono text-sm font-semibold text-foreground" data-setup-key>{setup.key.replace(/(.{4})(?=.)/g, "$1 ")}</code>
                <Btn onClick={copy}>
                  {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />} {copied ? "Copied" : "Copy"}
                </Btn>
              </p>
              <p>
                <a href={setup.link} className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
                  <Smartphone className="h-4 w-4" aria-hidden /> On your phone now? Open it in the app
                </a>
              </p>
            </div>
          </div>
        </Step>
        <Step n={3} title="Type the 6 digits the app shows">
          <CodeForm
            action="Turn it on"
            label="Code"
            onSubmit={async (code) => {
              await adminApi.confirmSecondStep(code);
              onDone();
            }}
            onCancel={onCancel}
            bare
          />
        </Step>
      </ol>
    </Section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3.5 px-4 py-4 sm:px-5">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground" aria-hidden>{n}</span>
      <div className="min-w-0 flex-1 text-sm text-muted-foreground">
        <h3 className="mb-1.5 mt-0.5 font-semibold text-foreground">{title}</h3>
        {children}
      </div>
    </li>
  );
}

/** Six digits and a button. Without a label no code is asked for (the server has the step off). */
function CodeForm({
  label,
  action,
  danger,
  bare,
  onSubmit,
  onCancel,
}: {
  label?: string;
  action: string;
  danger?: boolean;
  bare?: boolean;
  onSubmit: (code: string) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (label && code.length !== 6) return setErr("Type all 6 digits.");
    setBusy(true);
    setErr("");
    try {
      await onSubmit(code);
    } catch (e: any) {
      setErr(e?.message || "That didn't work.");
      setCode("");
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className={`space-y-3 ${bare ? "" : "p-4 sm:p-5"}`}>
      {label && (
        <div className="max-w-[15rem]">
          <Field label={label}>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className={`${inputCls} min-h-11 text-center text-lg font-semibold tracking-[0.3em] tabular-nums`}
              inputMode="numeric"
              autoComplete="one-time-code"
            />
          </Field>
        </div>
      )}
      {err && <ErrorBox message={err} />}
      <div className="flex flex-wrap gap-2">
        <Btn type="submit" tone={danger ? "danger" : "primary"} busy={busy}>{action}</Btn>
        <Btn onClick={onCancel} disabled={busy}>Cancel</Btn>
      </div>
    </form>
  );
}

/** Drawn here, so the key never goes to a website that makes QR codes. Always dark on white: phones read that best. */
function Qr({ text }: { text: string }) {
  const rows = useMemo(() => qrSquares(text), [text]);
  if (!rows) return null;
  const path = rows.flatMap((r, y) => r.map((on, x) => (on ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join("");
  const side = rows.length + 8;
  return (
    <svg viewBox={`0 0 ${side} ${side}`} className="h-44 w-44 shrink-0 rounded-xl border bg-white" shapeRendering="crispEdges" role="img" aria-label="QR code for your authenticator app">
      <path d={path} fill="#000" />
    </svg>
  );
}
