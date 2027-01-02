import { cameName, changeName, standsName } from "@/components/admin/plainNames";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Ban, CalendarClock, ChevronLeft, FlaskConical, Gift, RotateCcw, ShieldCheck, Trash2, Undo2, XCircle } from "lucide-react";
import { COUNTRY_NAME, CountryPill, Fact, initials, Pill, Section } from "@/components/admin/primitives";
import { adminApi, AccountOverview, DeletionPreview, GRANTABLE, LastPayment, Metric, PLAN_LABEL, planCodeOf, RETIRED, SubscriptionRow } from "@/components/admin/api/adminApi";
import { adminHrApi, HrDetailResponse } from "@/components/admin/api/adminHrService";
import { UserCredits } from "@/components/admin/UserCredits";
import { Explain, Tech } from "@/components/admin/guide";
import { PageFrame, useTab } from "@/components/admin/page";
import { PERSON_PARTS } from "@/components/admin/pages";
import { Choices } from "@/components/admin/strip";
import {
  Btn, Confirm, DataTable, Dialog, Empty, ErrorBox, fmtDate, fmtDay, fromNow, inputCls, jobStatusName, Loading, money, num, PlanPill,
  SourcePill, StatusDot, UsageBar, useLoad, useToast, words,
} from "@/components/admin/kit";
import { LiveDot, TheirVisits } from "./LiveNow";
import { signInWay } from "./SignIns";

type Panel = null | "grant" | "endDate" | "endNow" | "endPaid" | "stripeCancel" | "stripeUndo" | "suspend" | "testerOn" | "testerOff" | "delete";

/** A test user: an admin's grant of the TEST plan (AdminSubscriptionService.setTester). */
const isTester = (sub: SubscriptionRow | null) => !!sub && sub.source === "ADMIN_GRANT" && planCodeOf(sub.planKey) === "TEST";

/** One account in full, and everything an admin can change on it. One part shows at a time (PERSON_PARTS, pages.ts). */
export function UserDetail() {
  const { id = "" } = useParams();
  const toast = useToast();
  const navigate = useNavigate();
  const [panel, setPanel] = useState<Panel>(null);
  const [tab, setTab] = useTab(PERSON_PARTS.map((p) => p.id));

  const { data, error, loading, reload } = useLoad(async () => {
    const [overview, hr] = await Promise.all([
      adminApi.overview(id),
      adminHrApi.getDetail(id).catch(() => null as HrDetailResponse | null),
    ]);
    return { overview, hr };
  }, [id]);

  if (loading && !data) return <Loading label="Loading this account…" />;
  if (error && !data) {
    return (
      <div className="space-y-3">
        <Link to="/users" className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:underline"><ChevronLeft className="h-4 w-4" aria-hidden /> People</Link>
        <ErrorBox message={error} onRetry={reload} />
      </div>
    );
  }
  if (!data) return null;

  const o: AccountOverview = data.overview;
  const a = o.account;
  const sub = o.subscription;
  const suspended = data.hr?.profile?.status === "Suspended";
  const cvs = Object.values(o.resumesBySource || {}).reduce((t, n) => t + (n || 0), 0);
  const done = (msg: string) => {
    toast.show(msg);
    reload();
  };

  return (
    <>
      <PageFrame
        back={{ to: "/users", label: "People" }}
        avatar={<span className="px-avatar h-12 w-12 text-base sm:h-14 sm:w-14 sm:text-lg" aria-hidden>{initials(a.name || a.email)}</span>}
        title={a.name || a.email}
        meta={
          <>
            {a.name && <p className="px-hero__soft break-all text-sm">{a.email}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
              <PlanPill planKey={sub?.planKey || a.planKey} name={sub?.planName || a.planName} />
              <StatusDot ok={!suspended} label={suspended ? "Suspended" : "Active"} />
              <CountryPill c={a.country} />
              {a.hiringCountry !== undefined && (
                <Pill tone={a.hiringCountry ? "info" : "muted"}>
                  {a.hiringCountry
                    ? `Hires in ${COUNTRY_NAME[a.hiringCountry as keyof typeof COUNTRY_NAME] || a.hiringCountry}`
                    : "Hiring country not chosen"}
                </Pill>
              )}
              <span className="px-hero__soft text-xs">{a.signedUpWith === "GOOGLE" ? "Signed up with Google" : "Signed up with email code"}</span>
              {!a.emailVerified && <Pill tone="warn">Didn't finish signing up</Pill>}
            </div>
            <p className="tech px-hero__soft mt-2 text-xs">Account id: <span className="break-all font-mono">{a.userId}</span></p>
          </>
        }
        side={suspended && <Btn onClick={() => setPanel("suspend")}><ShieldCheck className="h-4 w-4" aria-hidden /> Let back in</Btn>}
        stats={[
          { label: "Joined", value: fmtDay(a.joinedAt), sub: fromNow(a.joinedAt) },
          {
            label: "Last active",
            value: a.live ? <LiveDot /> : fromNow(a.lastActiveAt ?? a.lastSignInAt) || "Never",
            sub: a.live ? a.liveOn : a.lastSignInAt ? `signed in ${fromNow(a.lastSignInAt)}, ${num(a.signIns30d)} times in 30 days` : "never signed in",
          },
          { label: "Searches", value: num(o.searches30d), sub: "in 30 days" },
          { label: "CVs saved", value: num(cvs), sub: "so far" },
        ]}
        parts={PERSON_PARTS}
        marks={{
          mailboxes: o.mailboxes.length ? { n: o.mailboxes.length } : undefined,
          feedback: o.feedback.length ? { n: o.feedback.length } : undefined,
        }}
        tab={tab}
        onTab={setTab}
      >
        {error && <ErrorBox message={error} onRetry={reload} />}

        {tab === "plan" && (
          <Section title="Their plan">
            <div className="space-y-5 p-4 sm:p-5">
              <PlanSummary sub={sub} />
              <div className="flex flex-wrap gap-2">
                <PlanActions sub={sub} onPick={setPanel} />
              </div>
            </div>
          </Section>
        )}

        {/* balance, give, remove, refund */}
        {tab === "credits" && <UserCredits userId={a.userId} />}

        {tab === "usage" && (
          <Section title="Usage" sub="What they've used, against what their plan allows.">
            <div className="p-4 sm:p-5"><Usage o={o} /></div>
          </Section>
        )}

        {tab === "activity" && <Done o={o} hr={data.hr} />}

        {tab === "mailboxes" && (
          <Section
            title="Mailboxes they connected"
            action={o.mailboxes.some((m) => !m.light) && <Link to="/activity?tab=mailboxes" className="px-btn px-btn--soft">Remove one</Link>}
          >
            {o.mailboxes.length === 0 ? (
              <Empty>No mailbox connected.</Empty>
            ) : (
              <ul className="divide-y">
                {o.mailboxes.map((m) => (
                  <li key={m.email + m.connectedAt} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3.5 text-sm sm:px-5">
                    <span className="min-w-0 break-all font-medium">{m.email}</span>
                    <span className="flex items-center gap-3 text-xs text-muted-foreground">
                      {m.connectedAt && <span>since {fmtDay(m.connectedAt)}</span>}
                      <span>{m.light ? "Light" : "Full"}</span>
                      <StatusDot ok={m.active} label={m.active ? "Working" : m.paused ? "Plan ended" : "Paused by them"} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        )}

        {tab === "feedback" && (
          <Section title="What they wrote to us">
            {o.feedback.length === 0 ? (
              <Empty>No help requests or feedback from them.</Empty>
            ) : (
              <ul className="divide-y">
                {o.feedback.map((f, i) => {
                  const isFeedback = f.source === "SIDEBAR" || f.source === "LOGOUT";
                  return (
                    <li key={i} className="px-4 py-4 text-sm sm:px-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="flex flex-wrap items-center gap-2">
                          <Pill tone={isFeedback ? "muted" : "info"}>{isFeedback ? "Feedback" : "Help request"}</Pill>
                          {isFeedback && <span>{f.rating ? `${"★".repeat(f.rating)}${"☆".repeat(5 - f.rating)}` : "No rating"}, {f.source === "LOGOUT" ? "when signing out" : "from the Feedback page"}</span>}
                          {f.status === "Resolved" && <span>{isFeedback ? "read" : "done"}</span>}
                          {f.status === "Working" && <span>being worked on</span>}
                          {f.phone && <a href={`tel:${f.phone}`} className="hover:underline">{f.phone}</a>}
                        </span>
                        <span>{fmtDay(f.createdAt)}</span>
                      </div>
                      {f.message && <p className="mt-2 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{f.message}</p>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>
        )}

        {tab === "history" && <History o={o} />}

        {tab === "account" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="px-card flex flex-col items-start gap-4 p-4 sm:p-5">
              <div className="flex-grow">
                <h2 className="text-base font-semibold">{suspended ? "Let them back in" : "Suspend this account"}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {suspended
                    ? "They're suspended now. They could sign in again straight away."
                    : "They're signed out everywhere and can't sign in again until you let them back in. Their data stays."}
                </p>
              </div>
              <Btn tone={suspended ? "primary" : "danger"} onClick={() => setPanel("suspend")}>
                {suspended ? <ShieldCheck className="h-4 w-4" aria-hidden /> : <Ban className="h-4 w-4" aria-hidden />}
                {suspended ? "Let back in" : "Suspend"}
              </Btn>
            </div>
            <div className="px-card flex flex-col items-start gap-4 p-4 sm:p-5">
              <div className="flex-grow">
                <h2 className="text-base font-semibold">Delete this account</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Removes their CVs, searches, ANIE chats, mailboxes, autopilot jobs and sign-in for good. Payment records are kept.
                </p>
              </div>
              <Btn tone="danger" onClick={() => setPanel("delete")}>
                <Trash2 className="h-4 w-4" aria-hidden /> Delete account
              </Btn>
            </div>
          </div>
        )}
      </PageFrame>

      {/* dialogs */}
      {panel === "delete" && (
        <DeleteAccountDialog
          userId={id}
          onClose={() => setPanel(null)}
          onDeleted={(msg) => navigate("/users", { replace: true, state: { notice: msg } })}
        />
      )}
      {panel === "grant" && <GrantDialog userId={id} current={sub} onClose={() => setPanel(null)} onDone={done} />}
      {panel === "endDate" && sub && <EndDateDialog sub={sub} onClose={() => setPanel(null)} onDone={done} />}
      {panel === "endNow" && sub && (
        <Confirm
          title="End this plan now?"
          body={<>They go back to <b>Free</b> straight away and get the "Subscription downgraded" email.</>}
          confirmLabel="End now"
          danger
          onConfirm={() => adminApi.endNow(id).then(() => done("Plan ended. They're on Free now."))}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === "endPaid" && sub && <EndPaidDialog sub={sub} onClose={() => setPanel(null)} onDone={done} />}
      {panel === "stripeCancel" && (
        <Confirm
          title="Cancel at the end of the paid period?"
          body={<>They keep {sub?.planName} until {fmtDay(sub?.currentPeriodEnd)}, then Stripe stops charging and they move to Free. You can undo this until then.</>}
          confirmLabel="Cancel at period end"
          danger
          onConfirm={() => adminApi.stripeCancel(id).then(() => done("Set to cancel at the end of the period."))}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === "stripeUndo" && (
        <Confirm
          title="Keep their paid plan?"
          body="The cancellation is removed; Stripe renews and charges them as usual."
          confirmLabel="Keep the plan"
          onConfirm={() => adminApi.stripeReactivate(id).then(() => done("Cancellation undone."))}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === "testerOn" && (
        <Confirm
          title="Make them a test user?"
          body={
            <>
              They get <b>every limit at its highest</b> and the features still in testing (global search today), with no
              end date and no email. Their current plan is replaced. Only admins can switch this on or off.
            </>
          }
          confirmLabel="Make test user"
          onConfirm={() => adminApi.setTester(id, true).then(() => done("They're a test user now."))}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === "testerOff" && (
        <Confirm
          title="Stop them being a test user?"
          body={<>They go back to <b>Free</b> straight away, like any downgrade: autopilot roles above Free pause and extra sign-ins end. No email is sent.</>}
          confirmLabel="Move to Free"
          danger
          onConfirm={() => adminApi.setTester(id, false).then(() => done("No longer a test user. They're on Free now."))}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === "suspend" && (
        <Confirm
          title={suspended ? "Let this account back in?" : "Suspend this account?"}
          body={
            suspended
              ? "They can sign in again straight away."
              : "They're signed out everywhere at once and can't sign in again (email code or Google) until you let them back in. Their data stays. Running hiring jobs aren't stopped — pause those from their account if needed."
          }
          confirmLabel={suspended ? "Let back in" : "Suspend"}
          danger={!suspended}
          onConfirm={() => adminApi.toggleStatus(id).then(() => done(suspended ? "They can sign in again." : "Suspended and signed out."))}
          onClose={() => setPanel(null)}
        />
      )}
      {toast.node}
    </>
  );
}

/** Their hiring jobs, emails, CVs and the rest: one list at a time. */
function Done({ o, hr }: { o: AccountOverview; hr: HrDetailResponse | null }) {
  const [show, setShow] = useState("visits");
  const emails: any[] = hr?.recentEmails || [];
  const cvs: any[] = hr?.recentResumes || [];
  return (
    <>
      <Choices
        label="Show"
        value={show}
        onChange={setShow}
        options={[
          { value: "visits", label: "When they used the app" },
          { value: "jobs", label: "Hiring jobs", n: o.agentJobs.length },
          ...(hr ? [{ value: "emails", label: "Last emails" }, { value: "cvs", label: "Last CVs" }] : []),
          { value: "rest", label: "Everything else" },
        ]}
      />
      {show === "visits" && <TheirVisits userId={o.account.userId} />}
      {show === "jobs" && (
        <Section title="Their hiring jobs">
          <DataTable
            rows={o.agentJobs}
            keyOf={(j) => j.id}
            empty="No hiring jobs."
            what="jobs"
            cols={[
              { label: "Job", lead: true, cell: (j) => <Link to={`/agent/${j.id}`} className="font-semibold hover:underline">{j.title || "Untitled job"}</Link> },
              { label: "Status", cell: (j) => jobStatusName(j.status) },
              { label: "Candidates", right: true, cell: (j) => num(j.candidates) },
            ]}
          />
        </Section>
      )}
      {show === "emails" && (
        <Section title="Last emails they sent">
          <DataTable
            rows={emails}
            keyOf={(_, i) => String(i)}
            empty="They haven't sent any."
            what="emails"
            cols={[
              { label: "To", lead: true, cell: (e) => <span className="break-words font-semibold">{e.to}</span> },
              { label: "Status", cell: (e) => e.status },
              { label: "When", cell: (e) => fmtDate(e.ts) },
            ]}
          />
        </Section>
      )}
      {show === "cvs" && (
        <Section title="Last CVs they saved">
          <DataTable
            rows={cvs}
            keyOf={(_, i) => String(i)}
            empty="They haven't saved any."
            what="CVs"
            cols={[
              { label: "File", lead: true, cell: (r) => <span className="break-words font-semibold">{r.file}</span> },
              { label: "How", cell: (r) => r.method || "Email" },
              { label: "When", cell: (r) => fmtDate(r.ts) },
            ]}
          />
        </Section>
      )}
      {show === "rest" && (
        <Section title="Everything else">
          <dl className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
            <Fact k="ANIE chats" v={num(o.anieConversations)} />
            <Fact k="Interview campaigns" v={num(o.interviews?.campaigns)} />
            <Fact
              k="Interviews"
              v={
                Object.keys(o.interviews?.sessionsByStatus || {}).length === 0 ? "None" : (
                  <Link to={`/interviews?owner=${encodeURIComponent(o.account.userId)}`} className="hover:underline">
                    {Object.entries(o.interviews.sessionsByStatus).map(([k, v]) => `${v} ${standsName(k).toLowerCase()}`).join(", ")}
                  </Link>
                )
              }
            />
            <Fact k="CVs saved" v={Object.entries(o.resumesBySource || {}).map(([k, v]) => `${num(v)} ${cameName(k)}`).join(", ") || "None"} />
            {hr && <Fact k="Emails sent so far" v={num(hr.stats.lifetimeEmailsSent)} />}
            <Fact k="Came from" v={o.cameFrom || "Not known"} />
            <Fact k="Privacy terms" v={o.account.policyVersion ? `Accepted ${o.account.policyVersion}, ${fmtDay(o.account.policyAcceptedAt)}` : "Not accepted yet"} />
          </dl>
        </Section>
      )}
    </>
  );
}

function History({ o }: { o: AccountOverview }) {
  const [show, setShow] = useState("signins");
  return (
    <>
      <Choices
        label="Show"
        value={show}
        onChange={setShow}
        options={[
          { value: "signins", label: "Sign-ins", n: o.recentSignIns.length },
          { value: "changes", label: "Changes to the account", n: o.history.length },
        ]}
      />
      {show === "signins" ? (
        <Section title="Last sign-ins">
          <DataTable
            rows={o.recentSignIns}
            keyOf={(s, i) => `${s.at}-${i}`}
            empty="No sign-ins recorded yet."
            what="sign-ins"
            cols={[
              { label: "When", lead: true, cell: (s) => <span className="flex flex-wrap items-center gap-2 font-medium">{fmtDate(s.at)}{s.firstSignIn && <Pill tone="ok">First time</Pill>}</span> },
              { label: "How", cell: (s) => signInWay(s.method) },
              { label: "IP address", tech: true, cell: (s) => <span className="font-mono text-xs">{s.ip || "—"}</span> },
            ]}
          />
        </Section>
      ) : (
        <Section title="Changes" sub="By an admin, by a payment, or by a plan.">
          {o.history.length === 0 ? (
            <Empty>Nothing recorded.</Empty>
          ) : (
            <ul className="divide-y">
              {o.history.map((h, i) => (
                <li key={i} className="px-4 py-3 text-sm sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5">
                    <span className="font-medium">{changeName(h.action)}</span>
                    <span className="text-xs text-muted-foreground">{fmtDate(h.createdAt || h.at)}</span>
                  </div>
                  {h.details && Object.keys(h.details).length > 0 && (
                    <div className="tech mt-0.5 break-words text-xs text-muted-foreground">
                      {Object.entries(h.details).slice(0, 6).map(([k, v]) => `${words(k)}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`).join(" · ")}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
    </>
  );
}

function PlanSummary({ sub }: { sub: SubscriptionRow | null }) {
  if (!sub) return <p className="text-sm text-muted-foreground">No subscription record — they're on Free.</p>;
  const explain: Record<string, string> = {
    STRIPE: "They pay through Stripe. Cancel at period end keeps the plan to the date paid for (you can undo it until then). End now stops it today, with or without a refund of the last payment. Either way the account is then plain Free and you can give it a plan.",
    RAZORPAY: "They pay through Razorpay (India). Cancel at period end keeps the plan to the date paid for (Razorpay can't undo a cancel). End now stops it today, with or without a refund of the last payment. Either way the account is then plain Free and you can give it a plan.",
    ADMIN_GRANT: "An admin gave this plan. You can move the end date, end it now or give another plan.",
    LAUNCH_OFFER: "Their free first month. You can move the end date, end it now or replace it with a plan you give.",
    FREE: "No paid plan. You can give them one, until a date or with no end.",
  };
  const paidBefore = sub.source === "FREE" && !!sub.endedSubscriptionId;
  const tester = isTester(sub);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-2xl font-semibold tracking-[-0.03em]">{PLAN_LABEL[planCodeOf(sub.planKey)] || sub.planName || sub.planKey}</span>
        <SourcePill source={sub.source} test={sub.paidInTest} />
        {tester && <Pill tone="warn">Test user</Pill>}
        {sub.cancelAtPeriodEnd && <Pill tone="warn">Cancels at period end</Pill>}
        {!sub.entitled && planCodeOf(sub.planKey) !== "FREE" && <Pill tone="bad">Not active</Pill>}
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Fact k="Ends" v={sub.endsAt ? `${fmtDay(sub.endsAt)} (${fromNow(sub.endsAt)})` : "No end date"} />
        <Fact k="Status" v={standsName(sub.status)} />
        {(sub.source === "STRIPE" || sub.source === "RAZORPAY") && <Fact k="Price" v={money(sub.amountCents, sub.currency)} />}
        {sub.source === "ADMIN_GRANT" && <Fact k="Given by" v={`${sub.adminGrantBy || "admin"}, ${fmtDay(sub.adminGrantedAt)}`} />}
        {sub.adminGrantNote && <Fact k="Note" v={sub.adminGrantNote} />}
      </dl>
      <Explain title="What the buttons below do">
        <p>
          {tester
            ? "A test user: every limit at its highest and the features still in testing (global search). Only admins switch it on or off; off moves them to Free, with no email."
            : sub.paidInTest
              ? "They bought this plan while Razorpay was in test mode, so no money was taken. They keep it until you end it, but its monthly credits don't come again until they pay for real or you give them a plan. They can buy any plan themselves."
              : explain[sub.source] || ""}
          {paidBefore && " They paid before; that subscription has ended, so nothing stops a new plan."}
        </p>
      </Explain>
    </div>
  );
}

function PlanActions({ sub, onPick }: { sub: SubscriptionRow | null; onPick: (p: Panel) => void }) {
  const source = sub?.source || "FREE";
  const tester = isTester(sub);
  const endPaid = (
    <Btn tone="danger" onClick={() => onPick("endPaid")}><Undo2 className="h-4 w-4" aria-hidden /> {sub?.paidInTest ? "End now" : "End now / refund"}</Btn>
  );
  if (source === "RAZORPAY") {
    return sub?.cancelAtPeriodEnd ? (
      <>
        <span className="self-center text-xs text-muted-foreground">Ends {fmtDay(sub.endsAt)}. Razorpay can't undo a cancel.</span>
        {endPaid}
      </>
    ) : (
      <>
        <Btn tone="danger" onClick={() => onPick("stripeCancel")}><XCircle className="h-4 w-4" aria-hidden /> Cancel at period end</Btn>
        {endPaid}
      </>
    );
  }
  if (source === "STRIPE") {
    return sub?.cancelAtPeriodEnd ? (
      <>
        <Btn onClick={() => onPick("stripeUndo")}><RotateCcw className="h-4 w-4" aria-hidden /> Undo cancel</Btn>
        {endPaid}
      </>
    ) : (
      <>
        <Btn tone="danger" onClick={() => onPick("stripeCancel")}><XCircle className="h-4 w-4" aria-hidden /> Cancel at period end</Btn>
        {endPaid}
      </>
    );
  }
  return (
    <>
      <Btn tone="primary" onClick={() => onPick("grant")}>
        <Gift className="h-4 w-4" aria-hidden /> {source === "FREE" ? "Give a plan" : source === "LAUNCH_OFFER" ? "Give a plan instead" : "Give another plan"}
      </Btn>
      {!tester && (source === "ADMIN_GRANT" || source === "LAUNCH_OFFER") && (
        <>
          <Btn onClick={() => onPick("endDate")}><CalendarClock className="h-4 w-4" aria-hidden /> Change end date</Btn>
          <Btn tone="danger" onClick={() => onPick("endNow")}><XCircle className="h-4 w-4" aria-hidden /> End now</Btn>
        </>
      )}
      {tester ? (
        <Btn tone="danger" onClick={() => onPick("testerOff")}><FlaskConical className="h-4 w-4" aria-hidden /> Stop test user</Btn>
      ) : (
        <Btn onClick={() => onPick("testerOn")}><FlaskConical className="h-4 w-4" aria-hidden /> Make test user</Btn>
      )}
    </>
  );
}

const tomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
};

/** The plans on sale today (SubscriptionTier.purchasable on the server): the pricing sheet's. */
const ON_SALE: string[] = ["FREELANCER_PRO", "FREELANCER_ELITE", "AGENCY_PRO"];

function GrantDialog({ userId, current, onClose, onDone }: { userId: string; current: SubscriptionRow | null; onClose: () => void; onDone: (m: string) => void }) {
  const [planKey, setPlanKey] = useState<string>(() => {
    const now = planCodeOf(current?.planKey);
    return (GRANTABLE as string[]).includes(now) ? now : "FREELANCER_PRO";
  });
  // Plans an admin added can be given too; the list still works if they can't be loaded.
  const [added, setAdded] = useState<{ key: string; name: string; base: string; soon: boolean }[]>([]);
  useEffect(() => {
    let live = true;
    adminApi
      .plans()
      .then((all) => {
        if (!live) return;
        const mine = all
          // Not one built on a retired plan: nobody new goes on those.
          .filter((p) => p.added && !(RETIRED as string[]).includes(String(p.baseTier || "")))
          .map((p) => ({ key: String(p.planKey), name: p.name || String(p.planKey), base: p.baseName || PLAN_LABEL[p.baseTier || ""] || "", soon: !!p.comingSoon }));
        setAdded(mine);
        const now = String(current?.planKey || "").toUpperCase();
        if (mine.some((p) => p.key === now)) setPlanKey(now);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [current?.planKey]);
  const addedPlan = added.find((p) => p.key === planKey);
  const planName = addedPlan?.name || PLAN_LABEL[planKey] || planKey;
  const comingSoon = addedPlan ? addedPlan.soon : !ON_SALE.includes(planKey);
  const [noEnd, setNoEnd] = useState(false);
  const [endsOn, setEndsOn] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [note, setNote] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await adminApi.grant(userId, { planKey, endsOn: noEnd ? null : endsOn, note: note.trim() || null, sendEmail });
      onDone(`${planName} given${noEnd ? " with no end date" : ` until ${fmtDay(endsOn)}`}.`);
      onClose();
    } catch (e: any) {
      setErr(e?.message || "That didn't work.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title="Give a plan" onClose={busy ? () => {} : onClose}>
      <form onSubmit={submit} className="space-y-4 text-sm">
        <div>
          <Choices
            wrap
            label="Plan"
            value={planKey}
            onChange={setPlanKey}
            options={[
              ...GRANTABLE.map((k) => ({
                value: k as string,
                label: ON_SALE.includes(k) ? PLAN_LABEL[k] : `${PLAN_LABEL[k]} (coming soon)`,
              })),
              ...added.map((p) => ({ value: p.key, label: p.name })),
            ]}
          />
          {addedPlan && <span className="mt-1.5 block text-xs text-muted-foreground">Works like {addedPlan.base}.</span>}
          {comingSoon && (
            <span className="mt-1.5 block text-xs text-muted-foreground">
              Not on sale yet: they get its limits early. To try features still in testing, use Make test user.
            </span>
          )}
        </div>
        <div>
          <span className="text-[13px] font-medium text-foreground/85">Until</span>
          <input type="date" className={`${inputCls} mt-1`} value={endsOn} min={tomorrow()} disabled={noEnd} onChange={(e) => setEndsOn(e.target.value)} required={!noEnd} />
          <label className="mt-2 flex items-center gap-2 text-xs">
            <input type="checkbox" checked={noEnd} onChange={(e) => setNoEnd(e.target.checked)} /> No end date
          </label>
          <p className="mt-1 text-xs text-muted-foreground">On that day they go back to Free and get an email saying so.</p>
        </div>
        <label className="block">
          <span className="text-[13px] font-medium text-foreground/85">Note (only admins see it)</span>
          <input className={`${inputCls} mt-1`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Pilot customer" maxLength={200} />
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} /> Email them that they have it
        </label>
        {err && <ErrorBox message={err} />}
        <div className="flex justify-end gap-2">
          <Btn type="button" onClick={onClose} disabled={busy}>Cancel</Btn>
          <Btn type="submit" tone="primary" busy={busy}>Give plan</Btn>
        </div>
      </form>
    </Dialog>
  );
}

/**
 * END A PAID PLAN NOW, with or without a refund (Stripe or Razorpay). The
 * subscription is cancelled first, the account moves to Free, then any refund
 * is sent - so a refund that fails still leaves the plan ended, and says so.
 */
function EndPaidDialog({ sub, onClose, onDone }: { sub: SubscriptionRow; onClose: () => void; onDone: (m: string) => void }) {
  const by = sub.source === "RAZORPAY" ? "Razorpay" : "Stripe";
  const [payment, setPayment] = useState<LastPayment | null | undefined>(undefined);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [mode, setMode] = useState<"NONE" | "FULL" | "PART" | "UNUSED">("NONE");
  const [late, setLate] = useState(false);
  const [part, setPart] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sure, setSure] = useState(false);

  const load = () => {
    setLoadErr(null);
    setPayment(undefined);
    adminApi.lastPayment(sub.userId).then(setPayment, (e: any) => {
      setPayment(null);
      setLoadErr(e?.message || `${by} didn't answer.`);
    });
  };
  useEffect(load, [sub.userId]);

  const refundable = payment ? Math.max(0, payment.amountPaid - payment.alreadyRefunded) : 0;
  const cur = payment?.currency || sub.currency;
  const partMinor = Math.round(parseFloat(part.replace(/,/g, "")) * 100);
  const partOk = Number.isFinite(partMinor) && partMinor > 0 && partMinor <= refundable;
  const canRefund = !!payment && refundable > 0;
  const unused = payment?.unusedOnly ?? null;
  const knowsCredits = payment?.planCredits != null && payment?.planCreditsLeft != null;
  const usedCredits = knowsCredits ? Math.max(0, (payment!.planCredits as number) - (payment!.planCreditsLeft as number)) : 0;
  const refundNow =
    mode === "FULL" ? refundable : mode === "PART" ? (partOk ? partMinor : 0) : mode === "UNUSED" ? (unused ?? 0) : 0;
  // More money back than the unused credits are worth: the rest of what they used becomes owed.
  const leavesOwed = knowsCredits && unused != null && refundNow > unused;
  const pastWindow = !!payment?.pastRefundWindow;
  const needsLate = pastWindow && mode !== "NONE";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "PART" && !partOk) {
      setErr(`Enter an amount above 0 and up to ${money(refundable, cur)}.`);
      return;
    }
    if (needsLate && !late) {
      setErr("Tick \"Refund anyway\" to refund a payment older than 7 days.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const r = await adminApi.endPaidNow(sub.userId, {
        refund: mode,
        amount: mode === "PART" ? partMinor : null,
        note: note.trim() || null,
        late: needsLate ? late : undefined,
      });
      if (r.refundProblem) {
        onDone(r.refundProblem);
      } else if (r.refund) {
        onDone(`Plan ended and ${money(r.refund.amount, r.refund.currency)} refunded. They're on Free now.`);
      } else {
        onDone("Plan ended. They're on Free now; nothing was refunded.");
      }
      onClose();
    } catch (e: any) {
      setErr(e?.message || "That didn't work.");
    } finally {
      setBusy(false);
    }
  };

  const choice = (value: "NONE" | "FULL" | "PART" | "UNUSED", label: React.ReactNode, disabled = false) => (
    <label className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 ${mode === value ? "border-primary bg-primary/[0.08]" : ""} ${disabled ? "opacity-50" : "cursor-pointer"}`}>
      <input type="radio" name="refund" className="mt-0.5" checked={mode === value} disabled={disabled} onChange={() => setMode(value)} />
      <span className="min-w-0">{label}</span>
    </label>
  );

  return (
    <Dialog title="End their paid plan now" onClose={busy ? () => {} : onClose}>
      <form onSubmit={submit} className="space-y-4 text-sm">
        <p className="text-muted-foreground">
          {sub.planName} through {by} stops <b>today</b>: no more charges, they move to <b>Free</b> straight away and get
          the "plan ended" email. To let them keep it until {fmtDay(sub.currentPeriodEnd)} instead, use Cancel at period end.
        </p>

        <div className="px-tile px-4 py-3">
          <div className="text-xs font-medium text-muted-foreground">Last payment</div>
          {payment === undefined && !loadErr && <div className="mt-1 text-muted-foreground">Asking {by}…</div>}
          {loadErr && <div className="mt-1"><ErrorBox message={loadErr} onRetry={load} /></div>}
          {payment === null && !loadErr && <div className="mt-1">None found on this subscription: there's nothing to refund here.</div>}
          {payment && (
            <div className="mt-1 break-words">
              {money(payment.amountPaid, payment.currency)}
              {payment.paidAt ? ` on ${fmtDay(payment.paidAt)}` : ""}
              {payment.alreadyRefunded > 0 && ` · ${money(payment.alreadyRefunded, payment.currency)} already refunded`}
              {knowsCredits && (
                <span className="block text-xs" data-plan-credits-used>
                  Used {usedCredits.toLocaleString()} of {(payment.planCredits as number).toLocaleString()} credits from
                  this payment
                </span>
              )}
              {payment.yearlyMonthPrice != null && (
                <span className="block text-xs" data-yearly-refund>
                  A yearly payment. Any refund charges the months they've had at the monthly price,{" "}
                  {money(payment.yearlyMonthPrice, payment.currency)} a month, so the 2 free months don't stay with them.
                  A part refund made in Razorpay instead ends the plan when the money they keep runs out.
                </span>
              )}
              <span className="block font-mono text-xs text-muted-foreground">{payment.reference}</span>
            </div>
          )}
        </div>

        <fieldset className="space-y-2">
          <legend className="mb-1 text-xs font-medium text-muted-foreground">Refund</legend>
          {choice("NONE", "No refund")}
          {unused != null &&
            choice(
              "UNUSED",
              <>
                {payment?.yearlyMonthPrice != null ? "What they haven't had" : "Only the unused credits"} — <b>{money(unused, cur)}</b>
                <span className="block text-xs text-muted-foreground">
                  {payment?.yearlyMonthPrice != null
                    ? "The year less the months they've had at the monthly price and this month's used credits. This is the usual refund."
                    : "Nothing is owed afterwards. This is the usual refund."}
                </span>
              </>,
              !canRefund || unused < 100,
            )}
          {choice("FULL", <>All of it{canRefund && <> — <b>{money(refundable, cur)}</b></>}</>, !canRefund)}
          {choice("PART", "Part of it", !canRefund)}
          {mode === "PART" && (
            <div className="pl-6">
              <input
                className={inputCls}
                inputMode="decimal"
                value={part}
                onChange={(e) => setPart(e.target.value)}
                placeholder={`Up to ${(refundable / 100).toFixed(2)} ${cur || ""}`}
                aria-label="Amount to refund"
              />
            </div>
          )}
          {leavesOwed && (
            <p className="px-note px-3 py-2 text-xs" data-refund-owes>
              This is more than their unused credits are worth, so the credits they already used become owed. They
              can't spend again until new credits pay that off.
            </p>
          )}
          {needsLate && (
            <label className="flex items-start gap-2 px-note px-3 py-2 text-xs" data-refund-late>
              <input type="checkbox" className="mt-0.5" checked={late} onChange={(e) => setLate(e.target.checked)} />
              <span>
                Paid {payment?.daysSincePaid ?? "more than 7"} days ago, past the 7-day refund window in our Refunds
                policy. <b>Refund anyway</b>
              </span>
            </label>
          )}
          {mode !== "NONE" && (
            <p className="text-xs text-muted-foreground">
              Goes back to the {by === "Razorpay" ? "card, UPI or bank account" : "card"} they paid with, from your {by} balance:{" "}
              {by === "Razorpay" ? "usually 5–7 working days" : "usually 5–10 days"}. One refund per payment from here; any
              further refund is made in the {by} dashboard.
            </p>
          )}
        </fieldset>

        <label className="block">
          <span className="text-[13px] font-medium text-foreground/85">Why (only admins see it)</span>
          <input className={`${inputCls} mt-1`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Asked for a refund on day 2" maxLength={300} />
        </label>

        <label className="flex items-start gap-2 text-xs">
          <input type="checkbox" className="mt-0.5" checked={sure} onChange={(e) => setSure(e.target.checked)} />
          <span>
            I understand this can't be undone: their {by} subscription is cancelled
            {refundNow > 0 ? <> and <b>{money(refundNow, cur)}</b> is refunded</> : ""}.
          </span>
        </label>

        {err && <ErrorBox message={err} />}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Btn type="button" onClick={onClose} disabled={busy}>Keep the plan</Btn>
          <Btn type="submit" tone="danger" busy={busy} disabled={!sure || (mode === "PART" && !partOk) || (needsLate && !late) || payment === undefined}>
            {refundNow > 0 ? `End now and refund ${money(refundNow, cur)}` : "End now"}
          </Btn>
        </div>
      </form>
    </Dialog>
  );
}

/**
 * Deleting an account for good. Shows what goes and what stays first; the
 * admin types the account's email to confirm. An account still paying, or an
 * admin account, can't be deleted here (the server says why).
 */
function DeleteAccountDialog({ userId, onClose, onDeleted }: { userId: string; onClose: () => void; onDeleted: (m: string) => void }) {
  const [preview, setPreview] = useState<DeletionPreview | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = () => {
    setLoadErr(null);
    setPreview(null);
    adminApi.deletionPreview(userId).then(setPreview, (e: any) => setLoadErr(e?.message || "That didn't load."));
  };
  useEffect(load, [userId]);

  const email = preview?.email || "";
  const matches = !!email && typed.trim().toLowerCase() === email.trim().toLowerCase();
  const items = (preview?.willRemove || []).filter((i) => i.count > 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview?.canDelete || !matches) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await adminApi.deleteAccount(userId, typed.trim());
      onDeleted(
        r.filesToRemove > 0
          ? `Account deleted. ${num(r.filesToRemove)} stored files are being removed in the background.`
          : "Account deleted.",
      );
    } catch (e: any) {
      setErr(e?.message || "That didn't work.");
      setBusy(false);
    }
  };

  return (
    <Dialog title="Delete this account for good" onClose={busy ? () => {} : onClose}>
      {!preview && !loadErr && <Loading label="Checking what's theirs…" />}
      {loadErr && <ErrorBox message={loadErr} onRetry={load} />}
      {preview && (
        <form onSubmit={submit} className="space-y-4 text-sm">
          <p className="break-words text-muted-foreground">
            <b className="text-foreground">{preview.name || email}</b>
            {preview.name && email ? <> ({email})</> : null}
            {" · "}
            {preview.planName}
          </p>

          {!preview.canDelete ? (
            <div role="alert" className="px-note px-3 py-2">
              {preview.blockedBecause}
            </div>
          ) : (
            <>
              <div>
                <h3 className="text-xs font-medium text-muted-foreground">Deleted</h3>
                <ul className="mt-1 divide-y rounded-xl border" aria-label="What is deleted">
                  {items.map((i) => (
                    <li key={i.key} className="flex items-baseline justify-between gap-3 px-3 py-1.5">
                      <span className="min-w-0">{i.label}</span>
                      <span className="shrink-0 tabular-nums">{num(i.count)}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-xs text-muted-foreground">
                  Mailboxes are disconnected first. If one can't be disconnected, nothing is deleted and you can try again.
                </p>
              </div>
              <div>
                <h3 className="text-xs font-medium text-muted-foreground">Kept</h3>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                  {preview.kept.map((k) => <li key={k}>{k}</li>)}
                </ul>
              </div>
              <label className="block">
                <span className="text-[13px] font-medium text-foreground/85">
                  Type their email to confirm: <span className="inline-block max-w-full break-words font-mono text-foreground">{email}</span>
                </span>
                <input
                  className={`${inputCls} mt-1`}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  aria-label="Their email"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={busy}
                />
              </label>
            </>
          )}

          {err && <ErrorBox message={err} />}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Btn type="button" onClick={onClose} disabled={busy}>{preview.canDelete ? "Keep the account" : "Go back"}</Btn>
            {preview.canDelete && (
              <Btn type="submit" tone="danger" busy={busy} disabled={!matches}>
                Delete for good
              </Btn>
            )}
          </div>
        </form>
      )}
    </Dialog>
  );
}

function EndDateDialog({ sub, onClose, onDone }: { sub: SubscriptionRow; onClose: () => void; onDone: (m: string) => void }) {
  const canHaveNoEnd = sub.source === "ADMIN_GRANT";
  const [noEnd, setNoEnd] = useState(canHaveNoEnd && !sub.endsAt);
  const [endsOn, setEndsOn] = useState(sub.endsAt ? sub.endsAt.slice(0, 10) : tomorrow());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await adminApi.setEndDate(sub.userId, noEnd ? null : endsOn);
      onDone(noEnd ? "End date removed." : `Now ends on ${fmtDay(endsOn)}.`);
      onClose();
    } catch (e: any) {
      setErr(e?.message || "That didn't work.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title="Change end date" onClose={busy ? () => {} : onClose}>
      <form onSubmit={submit} className="space-y-4 text-sm">
        <p className="text-muted-foreground">
          {sub.planName} ({sub.source === "LAUNCH_OFFER" ? "free first month" : "given by an admin"}) now ends {sub.endsAt ? fmtDay(sub.endsAt) : "never"}.
        </p>
        <div>
          <span className="text-[13px] font-medium text-foreground/85">New end date</span>
          <input type="date" className={`${inputCls} mt-1`} value={endsOn} min={tomorrow()} disabled={noEnd} onChange={(e) => setEndsOn(e.target.value)} required={!noEnd} />
          {canHaveNoEnd && (
            <label className="mt-2 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={noEnd} onChange={(e) => setNoEnd(e.target.checked)} /> No end date
            </label>
          )}
        </div>
        {err && <ErrorBox message={err} />}
        <div className="flex justify-end gap-2">
          <Btn type="button" onClick={onClose} disabled={busy}>Cancel</Btn>
          <Btn type="submit" tone="primary" busy={busy}>Save</Btn>
        </div>
      </form>
    </Dialog>
  );
}

function Usage({ o }: { o: AccountOverview }) {
  const u = o.usage;
  if (!u) return <Empty>Usage couldn't be read for this account.</Empty>;
  const rows: [string, Metric | undefined][] = [
    ["Searches", u.search],
    ["Emails", u.outreach],
    ["CVs saved, from mail and uploads", u.resumeSaves ?? u.bulkIngest],
    ["Interviews", u.interviewSchedule],
  ];
  const resets = (m?: Metric) => {
    if (!m) return undefined;
    const per = !m.period ? "" : /da(y|i)/i.test(m.period) ? "each day" : /month/i.test(m.period) ? "each month" : words(m.period).toLowerCase();
    return [per, m.resetsAt ? `starts again ${fromNow(m.resetsAt)}` : ""].filter(Boolean).join(", ") || undefined;
  };
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map(([label, m]) =>
        m && m.period === "CREDITS" ? (
          // Credits pay for each CV: no monthly number to fill, only what the balance covers.
          <UsageBar key={label} label={`${label}: on credits`} used={0} max={0} note={`covers about ${m.remaining.toLocaleString()} more, no monthly limit`} />
        ) : m ? (
          <UsageBar key={label} label={label} used={m.used} max={m.max} note={resets(m)} />
        ) : null,
      )}
      {u.jobsNoMonthlyLimit ? (
        <UsageBar
          label="Hiring jobs at a time"
          used={u.jobsRunning || 0}
          max={u.maxConcurrentJobs || 0}
          note={`${u.jobsThisMonth || 0} started this month, no monthly limit on credits`}
        />
      ) : (
        u.jobsPerMonth !== undefined && <UsageBar label="Hiring jobs this month" used={u.jobsThisMonth || 0} max={u.jobsPerMonth || 0} note={`${u.jobsRunning || 0} running of ${u.maxConcurrentJobs || 0} at a time`} />
      )}
      {u.maxGrants !== undefined && <UsageBar label="Full mailboxes" used={u.totalGrantsConnected ?? u.activeGrants ?? 0} max={u.maxGrants || 0} />}
    </div>
  );
}
