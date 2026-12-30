import { useState } from "react";
import { Check, Copy, FlaskConical, Power, Radio, X } from "lucide-react";
import { Pill, Section, Stat } from "@/components/admin/primitives";
import { adminLightMailApi, type LightMailSetup, type Open } from "@/components/admin/api/adminNylasService";
import { Btn, Confirm, ErrorBox, fmtDate, fromNow, Loading, num, useLoad, useToast } from "@/components/admin/kit";
import { Explain } from "@/components/admin/guide";
import { Choices } from "@/components/admin/strip";

/* LIGHT MAILBOX: the mailbox of the 7-day free trial. They send from their own
   Gmail and get an address of ours for CVs; it ends by itself with the trial,
   and paid plans have full mailboxes instead. Three things have to be ready before it
   works (the domain's mail, Brevo, Google), so this page checks each one and
   says what to do. Nobody sees any of it until the switches below are on. */

const WHO: { value: Open; label: string; icon: typeof Radio }[] = [
  { value: "ON", label: "Everyone in the trial", icon: Radio },
  { value: "TEST", label: "Test users only", icon: FlaskConical },
  { value: "OFF", label: "Nobody", icon: Power },
];

const whoName = (o: Open) => WHO.find((w) => w.value === o)?.label ?? o;

/** "cv" for cv.finitezen.com: what goes in the name box at the domain's company. */
const recordName = (domain: string) => domain.split(".").slice(0, -2).join(".") || "@";

export function LightMail() {
  const { data, error, loading, reload, setData } = useLoad(() => adminLightMailApi.setup());
  const [asking, setAsking] = useState<{ what: "receiving" | "gmail"; to: Open } | null>(null);
  const [busy, setBusy] = useState<"check" | "brevo" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const toast = useToast();

  if (loading && !data) return <Loading label="Checking the light mailbox…" />;
  if (error && !data) return <ErrorBox message={`Couldn't check the light mailbox. ${error}`} onRetry={reload} />;
  if (!data) return null;

  const run = async (what: "check" | "brevo", work: () => Promise<LightMailSetup>, done: string) => {
    setBusy(what);
    setErr(null);
    try {
      setData(await work());
      toast.show(done);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const canReceive = data.mxOk && data.hook === "OK";
  const name = recordName(data.domain);

  return (
    <>
      <Explain title="What a light mailbox is">
        <p>
          Only for people in their 7-day free trial. They connect their Gmail with one press, so their emails, interview
          invites and the hiring agent go out from it. We can&apos;t read that Gmail. They also get an address like name@{data.domain}:
          every CV sent or forwarded to it is saved.
        </p>
        <p>
          When the trial ends it disconnects by itself, and they see that it was connected and isn&apos;t in use. On a paid plan
          there is no light mailbox: they connect their own full one. It costs us nothing per person.
        </p>
      </Explain>

      <div className="px-card grid grid-cols-1 gap-3 p-4 sm:grid-cols-3 sm:p-5">
        <Stat label="People with a light mailbox" value={num(data.people)} />
        <Stat label="Send from their Gmail" value={num(data.withGmail)} />
        <Stat label="Last email came in" value={data.lastMailAt ? fromNow(data.lastMailAt) : "None yet"} sub={data.lastMailAt ? fmtDate(data.lastMailAt) : undefined} />
      </div>

      <Section
        title="Set it up"
        sub="Do these once, from the top."
        action={<Btn busy={busy === "check"} onClick={() => run("check", adminLightMailApi.setup, "Checked again.")}>Check again</Btn>}
      >
        <ol className="divide-y">
          <Step n={1} ok={data.mxOk} title={`Send the mail for ${data.domain} to Brevo`}>
            {data.mxOk ? (
              <p>Done. The domain&apos;s mail goes to Brevo.</p>
            ) : (
              <>
                <p>
                  Where you manage your domain&apos;s DNS (Cloudflare, for example), add these two records. They are for {data.domain}{" "}
                  only: your normal email isn&apos;t touched.
                </p>
                <div className="grid gap-2">
                  {data.mxWanted.map((host, i) => (
                    <div key={host} className="px-tile flex flex-wrap items-center gap-x-5 gap-y-1.5 px-3 py-2.5 text-[13px]" data-mx-record>
                      <Bit k="Type" v="MX" />
                      <Bit k="Name" v={name} />
                      <Bit k="Value" v={host} copy />
                      <Bit k="Priority" v={String((i + 1) * 10)} />
                    </div>
                  ))}
                </div>
                <p>
                  {data.mxError
                    ? data.mxError
                    : data.mx.length > 0
                      ? `Now it says ${data.mx.join(", ")}.`
                      : "No mail record found yet. A new one can take from a few minutes to a day to show."}
                </p>
              </>
            )}
          </Step>

          <Step n={2} ok={data.hook === "OK"} title="Let Brevo pass the mail on to us">
            {data.hook === "OK" ? (
              <p>Done. Every email Brevo gets for {data.domain} is passed on to the app.</p>
            ) : data.hook === "NO_KEY" ? (
              <p>The server has no Brevo key. Set <b className="font-semibold text-foreground">brevo.api.key</b> there, then check again.</p>
            ) : (
              <>
                <p>
                  {data.hook === "OTHER"
                    ? "Brevo passes this mail on to another address. Press Connect to change it to this server."
                    : "Press Connect and we set it up at Brevo for you."}{" "}
                  If Brevo says it doesn&apos;t know the domain, add {data.domain} in Brevo under Senders, Domains, do what it
                  asks to verify it, and press Connect again.
                </p>
                {data.hookError && <p>Brevo said: {data.hookError}</p>}
                <Btn tone="primary" busy={busy === "brevo"} onClick={() => run("brevo", adminLightMailApi.connect, "Brevo is connected.")}>
                  Connect
                </Btn>
              </>
            )}
            {err && <ErrorBox message={err} />}
          </Step>

          <Step n={3} ok={data.googleKeys ? null : false} title="Let people send from their Gmail">
            {data.googleKeys ? (
              <p>The Google keys are on the server. This page can&apos;t look inside Google Cloud, so check these there:</p>
            ) : (
              <>
                <p>
                  Make a new project in Google Cloud, only for this. Don&apos;t use the one people sign in with: Google checks a
                  project that sends emails, and sign-in must not wait for that. Make an OAuth client (Web application) in it, and
                  put its two values on the server:
                </p>
                <div className="grid gap-2">
                  <div className="px-tile flex flex-wrap items-center gap-x-5 gap-y-1.5 px-3 py-2.5 text-[13px]">
                    <Bit k="Client ID" v="LIGHT_GOOGLE_CLIENT_ID" copy />
                  </div>
                  <div className="px-tile flex flex-wrap items-center gap-x-5 gap-y-1.5 px-3 py-2.5 text-[13px]">
                    <Bit k="Client secret" v="LIGHT_GOOGLE_CLIENT_SECRET" copy />
                  </div>
                </div>
                {data.googleClient === "HALF" && (
                  <p className="text-amber-700 dark:text-amber-300">Only one of the two is on the server. Set both, then restart it.</p>
                )}
                <p>In the same Google project:</p>
              </>
            )}
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Turn on the “Gmail API” for the project.</li>
              <li>
                In the app&apos;s sign-in settings, add this redirect address:
                <span className="mt-1 block"><Bit k="" v={data.googleRedirect} copy /></span>
              </li>
              <li>Add the permission “Send email on your behalf” (gmail.send), and only that one.</li>
              <li>Publish the app, and send it to Google for checking. Until they approve it, people see a warning page first, and only 100 can connect.</li>
            </ul>
            {data.googleClientId && <p className="tech break-all font-mono text-xs">Client id: {data.googleClientId}</p>}
          </Step>
        </ol>
      </Section>

      <Section title="Who can use it" sub="Try it with a test user first, then open it to everyone in their free trial. A change applies within 15 seconds.">
        <div className="grid gap-6 p-4 sm:p-5">
          <Switchable
            title="CV addresses"
            about="People in the trial get their own address, and the CVs sent to it are saved."
            now={data.receiving}
            warn={data.receiving !== "OFF" && !canReceive ? "Steps 1 and 2 aren't finished, so CVs sent to these addresses get lost." : null}
            onPick={(to) => setAsking({ what: "receiving", to })}
          />
          <Switchable
            title="Sending from Gmail"
            about="People in the trial can connect their Gmail, so their emails go out from it. The app then says so everywhere."
            now={data.gmail}
            warn={data.gmail !== "OFF" && !data.googleKeys ? "The Google keys aren't on the server, so nobody sees it yet." : null}
            onPick={(to) => setAsking({ what: "gmail", to })}
          />
        </div>
      </Section>

      {asking && (
        <Confirm
          title={`${asking.what === "receiving" ? "CV addresses" : "Sending from Gmail"}: ${whoName(asking.to).toLowerCase()}?`}
          confirmLabel={asking.to === "ON" ? "Open it" : asking.to === "TEST" ? "Test users only" : "Switch it off"}
          danger={asking.to === "OFF" || (asking.what === "receiving" && !canReceive)}
          body={consequence(asking.what, asking.to, canReceive)}
          onConfirm={() =>
            adminLightMailApi.save({ [asking.what]: asking.to }).then((v) => {
              setData(v);
              toast.show("Saved.");
            })
          }
          onClose={() => setAsking(null)}
        />
      )}
      {toast.node}
    </>
  );
}

function consequence(what: "receiving" | "gmail", to: Open, canReceive: boolean) {
  if (to === "OFF") {
    return what === "receiving"
      ? "Nobody can get an address, and the ones people already have stop working: CVs sent to them while it is off are lost."
      : "Nobody can connect a Gmail any more. The ones already connected keep sending.";
  }
  const lost = what === "receiving" && to === "TEST" ? " Everyone else's address stops working, if they already had one." : "";
  const who = to === "ON" ? "Everyone in their 7-day free trial sees it on their Mailboxes page. Paid plans never do." : `Only test users see it on their Mailboxes page.${lost}`;
  return what === "receiving" && !canReceive
    ? `${who} Steps 1 and 2 aren't finished yet: until they are, CVs sent to these addresses get lost.`
    : who;
}

function Step({ n, ok, title, children }: { n: number; /** null: it can't be checked from here. */ ok: boolean | null; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3.5 px-4 py-4 sm:px-5" data-step={n} data-done={ok === null ? "unknown" : ok}>
      <span
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[13px] font-semibold ${
          ok ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300" : "text-muted-foreground"
        }`}
        aria-hidden
      >
        {ok ? <Check className="h-4 w-4" /> : n}
      </span>
      <div className="min-w-0 flex-1 space-y-2.5 text-sm text-muted-foreground">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold text-foreground">{title}</h3>
          <Pill tone={ok === null ? "muted" : ok ? "ok" : "warn"}>{ok === null ? "Check it yourself" : ok ? "Ready" : "To do"}</Pill>
        </div>
        {children}
      </div>
    </li>
  );
}

/** One value to type somewhere else, with a copy button when it is long. */
function Bit({ k, v, copy }: { k: string; v: string; copy?: boolean }) {
  const [said, setSaid] = useState<"" | "ok" | "no">("");
  const press = async () => {
    try {
      await navigator.clipboard.writeText(v);
      setSaid("ok");
    } catch {
      setSaid("no");
    }
    setTimeout(() => setSaid(""), 1800);
  };
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
      {k && <span className="text-xs text-muted-foreground">{k}</span>}
      <span className="min-w-0 select-all break-all font-mono text-[13px] text-foreground">{v}</span>
      {copy && (
        <button
          type="button"
          onClick={press}
          aria-label={`Copy ${v}`}
          title={said === "no" ? "Couldn't copy: select it instead" : "Copy"}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:text-foreground"
        >
          {said === "ok" ? <Check className="h-3.5 w-3.5" /> : said === "no" ? <X className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
      )}
    </span>
  );
}

function Switchable({ title, about, now, warn, onPick }: { title: string; about: string; now: Open; warn: string | null; onPick: (to: Open) => void }) {
  return (
    <div className="grid gap-2.5" data-switch={title}>
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="text-sm text-muted-foreground">{about}</p>
      </div>
      <Choices
        ask
        wrap
        hideLabel
        label={`${title}: who can use it`}
        value={now}
        onChange={(v) => onPick(v as Open)}
        options={WHO.map((w) => ({ value: w.value, label: w.label, icon: w.icon }))}
      />
      {warn && <p className="text-sm font-medium text-amber-700 dark:text-amber-300">{warn}</p>}
    </div>
  );
}
