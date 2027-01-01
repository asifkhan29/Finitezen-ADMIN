import { useState } from "react";
import { Link } from "react-router-dom";
import { Send } from "lucide-react";

import { adminApi, type NewPerson, type WelcomeMail } from "@/components/admin/api/adminApi";
import { Btn, type Col, DataTable, Dialog, ErrorBox, fmtDate, fromNow, inputCls, Loading, num, useLoad } from "@/components/admin/kit";
import { Pill, Section } from "@/components/admin/primitives";

/**
 * The welcome and the daily "complete your profile" emails: each as it is sent,
 * a way to send one to yourself (to see whether it lands in the inbox, Promotions
 * or spam), and what every new person of the last 30 days got.
 */
export function WelcomeEmails({ welcomeOn, reminderOn, days, onToast }: {
  welcomeOn: boolean;
  reminderOn: boolean;
  days: number;
  onToast: (m: string) => void;
}) {
  const { data, error, loading, reload } = useLoad(() => adminApi.welcomeEmails(), []);
  const [open, setOpen] = useState<WelcomeMail | null>(null);
  return (
    <>
      <Section
        title="Welcome and profile emails"
        sub={
          `${welcomeOn ? "The welcome goes straight after signing up." : "The welcome email is off."} ` +
          (reminderOn
            ? `The first reminder goes about 3 hours after signing up, then one every day until the profile is complete, for ${days} ${days === 1 ? "day" : "days"} at most.`
            : "The reminder is off.")
        }
      >
        {error ? (
          <div className="p-4">
            <ErrorBox message={error} onRetry={reload} />
          </div>
        ) : !data ? (
          loading && <Loading />
        ) : (
          <>
            <p className="border-b px-4 py-3.5 text-[13px] text-muted-foreground sm:px-5">
              {num(data.welcomed)} {data.welcomed === 1 ? "person" : "people"} welcomed, {num(data.reminded)} reminded
              {data.reminded > 0 &&
                `, ${num(data.completed)} of those completed the profile (${Math.round((100 * data.completed) / data.reminded)}%)`}
              .
            </p>
            <ul className="divide-y" data-welcome-emails>
              {data.mails.map((m) => (
                <li key={m.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-semibold">{m.subject}</p>
                    <p className="mt-0.5 text-[13px] text-muted-foreground">{m.when}</p>
                  </div>
                  <Btn onClick={() => setOpen(m)}>Read it</Btn>
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>
      {data && (
        <Section title="New people" sub="Everyone who signed up in the last 30 days, newest first (100 at most).">
          <DataTable cols={PEOPLE} rows={data.people} keyOf={(p) => p.userId} step={10} what="people" empty="Nobody signed up in the last 30 days." />
        </Section>
      )}
      {open && <Preview mail={open} onClose={() => setOpen(null)} onToast={onToast} />}
    </>
  );
}

const Small = ({ children }: { children: React.ReactNode }) => <span className="block text-xs text-muted-foreground">{children}</span>;

const STATE: Record<NewPerson["state"], { tone: "muted" | "ok" | "warn" | "info"; label: string; why?: string }> = {
  COMPLETE: { tone: "ok", label: "Profile complete" },
  NEXT: { tone: "info", label: "Next reminder" },
  STOPPED: { tone: "warn", label: "No more reminders", why: "The days are over" },
  NO_CREDITS: { tone: "muted", label: "Not reminded", why: "On a paid plan, or had free credits before" },
  OFF: { tone: "muted", label: "Not reminded", why: "Turned tips emails off" },
  SWITCHED_OFF: { tone: "muted", label: "Not reminded", why: "The reminder is off" },
};

const PEOPLE: Col<NewPerson>[] = [
  {
    label: "Who",
    lead: true,
    cell: (p) => (
      <Link to={`/users/${encodeURIComponent(p.userId)}`} className="font-semibold [overflow-wrap:anywhere] hover:underline">
        {p.email}
      </Link>
    ),
  },
  {
    label: "Signed up",
    cell: (p) => (
      <>
        <span className="whitespace-nowrap">{fmtDate(p.joinedAt)}</span>
        <Small>{fromNow(p.joinedAt)}</Small>
      </>
    ),
  },
  {
    label: "Welcome email",
    cell: (p) =>
      !p.welcomeAt ? "—" : p.welcomeFailed ? <Pill tone="bad">Not sent</Pill> : <span className="whitespace-nowrap">{fmtDate(p.welcomeAt)}</span>,
  },
  {
    label: "Reminders",
    cell: (p) =>
      p.reminders === 0 ? "None yet" : (
        <>
          {num(p.reminders)} sent
          <Small>last {fmtDate(p.lastAt)}</Small>
        </>
      ),
  },
  {
    label: "Now",
    cell: (p) => {
      const s = STATE[p.state];
      const why = p.nextAt ? fmtDate(p.nextAt) : s.why;
      return (
        <>
          <Pill tone={s.tone}>{s.label}</Pill>
          {why && <Small>{why}</Small>}
        </>
      );
    },
  },
];

/** The address the last one went to, kept in this browser. */
const MY_ADDRESS = "fz_test_email_to";

function Preview({ mail, onClose, onToast }: { mail: WelcomeMail; onClose: () => void; onToast: (m: string) => void }) {
  const { data, error, loading, reload } = useLoad(() => adminApi.welcomeEmailPreview(mail.key), [mail.key]);
  const [to, setTo] = useState(() => localStorage.getItem(MY_ADDRESS) ?? "");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const sendMe = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFailed(null);
    try {
      const sent = await adminApi.sendWelcomeEmail(mail.key, to.trim());
      localStorage.setItem(MY_ADDRESS, sent.to);
      onToast(`Sent to ${sent.to}.`);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : "Couldn't send it.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title={mail.subject} onClose={onClose} wide>
      <p className="mb-3 text-[13px] text-muted-foreground">
        As it is sent{mail.key === "WELCOME" ? "" : ", with a made-up name"}. Send it to yourself to see where it lands: inbox, Promotions or spam.
      </p>
      <form onSubmit={sendMe} className="mb-3 flex flex-wrap items-center gap-2">
        <input
          type="email"
          required
          value={to}
          onChange={(e) => setTo(e.target.value)}
          placeholder="Your email address"
          aria-label="Send it to this address"
          autoComplete="email"
          className={`${inputCls} min-w-0 flex-1 basis-48`}
        />
        <Btn type="submit" busy={busy} disabled={!to.trim()}>
          <Send className="h-4 w-4" aria-hidden /> Send it to me
        </Btn>
      </form>
      {failed && (
        <div className="mb-3">
          <ErrorBox message={failed} />
        </div>
      )}
      {loading ? (
        <Loading />
      ) : error || typeof data !== "string" ? (
        <ErrorBox message={error ?? "Couldn't load it."} onRetry={reload} />
      ) : (
        // No scripts, no links out of the frame: it is only looked at.
        <iframe title={mail.subject} srcDoc={data} sandbox="" className="h-[60vh] w-full rounded-xl border bg-white" />
      )}
    </Dialog>
  );
}
