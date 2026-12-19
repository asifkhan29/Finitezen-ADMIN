import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Ban, CalendarClock, FlaskConical, Gift, RotateCcw, ShieldCheck, Trash2, Undo2, XCircle } from "lucide-react";
import { CountryPill, Pill, Section, Stat, Td, Th } from "@/components/admin/primitives";
import { adminApi, AccountOverview, DeletionPreview, GRANTABLE, LastPayment, Metric, PLAN_LABEL, planCodeOf, RETIRED, SubscriptionRow } from "@/components/admin/api/adminApi";
import { adminHrApi, HrDetailResponse } from "@/components/admin/api/adminHrService";
import { UserCredits } from "@/components/admin/UserCredits";
import { Explain, Tabs, useTab, Tech } from "@/components/admin/guide";
import {
  Btn, Confirm, Dialog, Empty, ErrorBox, fmtDate, fmtDay, fromNow, inputCls, Loading, money, num, PlanPill, Select,
  SourcePill, StatusDot, UsageBar, useLoad, useToast, words,
} from "@/components/admin/kit";

type Panel = null | "grant" | "endDate" | "endNow" | "endPaid" | "stripeCancel" | "stripeUndo" | "suspend" | "testerOn" | "testerOff" | "delete";

/** A test user: an admin's grant of the TEST plan (AdminSubscriptionService.setTester). */
const isTester = (sub: SubscriptionRow | null) => !!sub && sub.source === "ADMIN_GRANT" && planCodeOf(sub.planKey) === "TEST";

/** One account in full, and everything an admin can change on it. */
export function UserDetail() {
  const { id = "" } = useParams();
  const toast = useToast();
  const navigate = useNavigate();
  const [panel, setPanel] = useState<Panel>(null);
  const [tab, setTab] = useTab(["plan", "activity", "mailboxes", "feedback", "history"]);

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
        <Link to="/users" className="text-xs text-muted-foreground hover:underline">← Users</Link>
        <ErrorBox message={error} onRetry={reload} />
      </div>
    );
  }
  if (!data) return null;

  const o: AccountOverview = data.overview;
  const a = o.account;
  const sub = o.subscription;
  const suspended = data.hr?.profile?.status === "Suspended";
  const done = (msg: string) => {
    toast.show(msg);
    reload();
  };

  return (
    <div className="space-y-6">
      {/* who */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link to="/users" className="text-xs text-muted-foreground hover:underline">← Users</Link>
          <h1 className="mt-1 break-words text-xl font-semibold">{a.name || a.email}</h1>
          <p className="break-all text-sm text-muted-foreground">{a.email}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <CountryPill c={a.country || undefined} />
            <PlanPill planKey={sub?.planKey || a.planKey} name={sub?.planName || a.planName} />
            <StatusDot ok={!suspended} label={suspended ? "Suspended" : "Active"} />
            <Pill tone="muted">{a.signedUpWith === "GOOGLE" ? "Signed up with Google" : "Signed up with email code"}</Pill>
            {!a.emailVerified && <Pill tone="warn">Sign-up not finished</Pill>}
          </div>
        </div>
        <Btn tone={suspended ? "default" : "danger"} onClick={() => setPanel("suspend")}>
          {suspended ? <ShieldCheck className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
          {suspended ? "Let back in" : "Suspend"}
        </Btn>
      </div>

      {error && <ErrorBox message={error} onRetry={reload} />}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Joined" value={fmtDay(a.joinedAt)} sub={fromNow(a.joinedAt)} />
        <Stat label="Last sign-in" value={a.lastSignInAt ? fromNow(a.lastSignInAt) : "Never"} sub={`${num(a.signIns30d)} sign-ins in 30 days`} />
        <Stat label="Searches" value={num(o.searches30d)} sub="last 30 days" />
        <Stat label="CVs saved" value={num(Object.values(o.resumesBySource || {}).reduce((t, n) => t + (n || 0), 0))} sub="all time" />
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "plan", label: "Plan and credits" },
          { id: "activity", label: "What they've done", badge: o.agentJobs.length || undefined },
          { id: "mailboxes", label: "Mailboxes", badge: o.mailboxes.length || undefined },
          { id: "feedback", label: "Feedback", badge: o.feedback.length || undefined },
          { id: "history", label: "Sign-ins and history" },
        ]}
      />

      {tab === "plan" && (
      <div className="space-y-6" role="tabpanel" aria-labelledby="tab-plan">
      <Section title="Plan">
        <div className="space-y-4 p-4">
          <PlanSummary sub={sub} />
          <div className="flex flex-wrap gap-2">
            <PlanActions sub={sub} onPick={setPanel} />
          </div>
        </div>
      </Section>

      {/* credits: balance, give, remove, refund */}
      <UserCredits userId={a.userId} />

      {/* usage */}
      <Section title="What they've used" action={<span className="text-xs text-muted-foreground">against their plan's limits</span>}>
        <div className="p-4"><Usage o={o} /></div>
      </Section>

      </div>
      )}

      {tab === "activity" && (
      <div className="space-y-6" role="tabpanel" aria-labelledby="tab-activity">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Section title={`Hiring agent jobs (${o.agentJobs.length})`}>
          {o.agentJobs.length === 0 ? (
            <Empty>No hiring jobs.</Empty>
          ) : (
            <ul className="divide-y">
              {o.agentJobs.slice(0, 20).map((j) => (
                <li key={j.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <Link to={`/agent/${j.id}`} className="min-w-0 truncate font-medium hover:underline">{j.title || "Untitled job"}</Link>
                  <span className="shrink-0 text-xs text-muted-foreground">{words(j.status)} · {num(j.candidates)} candidates</span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Other activity">
          <dl className="grid grid-cols-2 gap-3 p-4 text-sm">
            <Fact k="ANIE chats" v={num(o.anieConversations)} />
            <Fact k="Interview campaigns" v={num(o.interviews?.campaigns)} />
            <Fact k="Interviews" v={Object.entries(o.interviews?.sessionsByStatus || {}).map(([k, v]) => `${v} ${words(k).toLowerCase()}`).join(", ") || "None"} />
            <Fact k="Resumes saved" v={Object.entries(o.resumesBySource || {}).map(([k, v]) => `${num(v)} ${words(k).toLowerCase()}`).join(", ") || "None"} />
            <Fact k="Privacy terms" v={a.policyVersion ? `Accepted ${a.policyVersion}, ${fmtDay(a.policyAcceptedAt)}` : "Not yet"} />
            {data.hr && <Fact k="Emails sent (all time)" v={num(data.hr.stats.lifetimeEmailsSent)} />}
          </dl>
        </Section>

      </div>
      </div>
      )}

      {tab === "mailboxes" && (
      <div role="tabpanel" aria-labelledby="tab-mailboxes">
        <Section title={`Mailboxes (${o.mailboxes.length})`}>
          {o.mailboxes.length === 0 ? (
            <Empty>No mailbox connected.</Empty>
          ) : (
            <ul className="divide-y">
              {o.mailboxes.map((m) => (
                <li key={m.email + m.connectedAt} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 truncate">{m.email}</span>
                  <span className="shrink-0"><StatusDot ok={m.active} label={m.active ? "Connected" : "Disconnected"} /></span>
                </li>
              ))}
            </ul>
          )}
        </Section>

      </div>
      )}

      {tab === "feedback" && (
      <div role="tabpanel" aria-labelledby="tab-feedback">
        <Section title={`Feedback and support requests (${o.feedback.length})`}>
          {o.feedback.length === 0 ? (
            <Empty>No feedback or support requests from them.</Empty>
          ) : (
            <ul className="max-h-72 divide-y overflow-y-auto">
              {o.feedback.map((f, i) => (
                <li key={i} className="px-4 py-2.5 text-sm">
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {f.source === "SIDEBAR" || f.source === "LOGOUT"
                        ? `${f.rating ? "★".repeat(f.rating) + "☆".repeat(5 - f.rating) : "No rating"} · Feedback, ${f.source === "LOGOUT" ? "when signing out" : "from the Feedback page"}`
                        : "Support request"}
                      {f.status === "Resolved" ? " · resolved" : ""}
                    </span>
                    <span>{fmtDay(f.createdAt)}</span>
                  </div>
                  {f.message && <p className="mt-1 whitespace-pre-wrap break-words">{f.message}</p>}
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
      )}

      {tab === "activity" && data.hr && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Section title="Last emails they sent">
            {data.hr.recentEmails.length === 0 ? (
              <Empty>None.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs text-muted-foreground"><tr><Th>To</Th><Th>Status</Th><Th>When</Th></tr></thead>
                  <tbody className="divide-y">
                    {data.hr.recentEmails.map((e: any, i: number) => (
                      <tr key={i}><Td className="max-w-[200px] truncate" title={e.to}>{e.to}</Td><Td>{e.status}</Td><Td className="whitespace-nowrap text-muted-foreground">{fmtDate(e.ts)}</Td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
          <Section title="Last resumes saved">
            {data.hr.recentResumes.length === 0 ? (
              <Empty>None.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs text-muted-foreground"><tr><Th>File</Th><Th>How</Th><Th>When</Th></tr></thead>
                  <tbody className="divide-y">
                    {data.hr.recentResumes.map((r: any, i: number) => (
                      <tr key={i}><Td className="max-w-[200px] truncate" title={r.file}>{r.file}</Td><Td>{r.method || "Email"}</Td><Td className="whitespace-nowrap text-muted-foreground">{fmtDate(r.ts)}</Td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        </div>
      )}

      {tab === "history" && (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" role="tabpanel" aria-labelledby="tab-history">
        <Section title="Recent sign-ins">
          {o.recentSignIns.length === 0 ? (
            <Empty>No sign-ins recorded yet.</Empty>
          ) : (
            <ul className="max-h-80 divide-y overflow-y-auto">
              {o.recentSignIns.map((s, i) => (
                <li key={i} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span>{fmtDate(s.at)}{s.firstSignIn && <span className="ml-2 text-xs text-emerald-600 dark:text-emerald-400">first</span>}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{s.method === "GOOGLE" ? "Google" : "Email code"}{s.ip ? <Tech>{` · ${s.ip}`}</Tech> : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="History" action={<span className="text-xs text-muted-foreground">admin changes, billing, plan</span>}>
          {o.history.length === 0 ? (
            <Empty>Nothing recorded.</Empty>
          ) : (
            <ul className="max-h-80 divide-y overflow-y-auto">
              {o.history.map((h, i) => (
                <li key={i} className="px-4 py-2.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{words(h.action)}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{fmtDate(h.createdAt || h.at)}</span>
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
      </div>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-red-500/30 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">Delete this account</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Removes their CVs, searches, ANIE chats, mailboxes, autopilot jobs and sign-in for good. Payment records are kept.
          </p>
        </div>
        <Btn tone="danger" className="shrink-0" onClick={() => setPanel("delete")}>
          <Trash2 className="h-3.5 w-3.5" />
          Delete account
        </Btn>
      </div>

      <p className="tech text-xs text-muted-foreground">Account id: <span className="font-mono">{a.userId}</span></p>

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
    </div>
  );
}

function Fact({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{k}</dt>
      <dd className="mt-0.5 break-words">{v}</dd>
    </div>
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
        <span className="text-lg font-semibold">{PLAN_LABEL[planCodeOf(sub.planKey)] || sub.planName || sub.planKey}</span>
        <SourcePill source={sub.source} />
        {tester && <Pill tone="warn">Test user</Pill>}
        {sub.cancelAtPeriodEnd && <Pill tone="warn">Cancels at period end</Pill>}
        {!sub.entitled && planCodeOf(sub.planKey) !== "FREE" && <Pill tone="bad">Not active</Pill>}
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Fact k="Ends" v={sub.endsAt ? `${fmtDay(sub.endsAt)} (${fromNow(sub.endsAt)})` : "No end date"} />
        <Fact k="Status" v={words(sub.status)} />
        {(sub.source === "STRIPE" || sub.source === "RAZORPAY") && <Fact k="Price" v={money(sub.amountCents, sub.currency)} />}
        {sub.source === "ADMIN_GRANT" && <Fact k="Given by" v={`${sub.adminGrantBy || "admin"}, ${fmtDay(sub.adminGrantedAt)}`} />}
        {sub.adminGrantNote && <Fact k="Note" v={sub.adminGrantNote} />}
      </dl>
      <Explain title="What the buttons below do">
        <p>
          {tester
            ? "A test user: every limit at its highest and the features still in testing (global search). Only admins switch it on or off; off moves them to Free, with no email."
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
    <Btn tone="danger" onClick={() => onPick("endPaid")}><Undo2 className="h-3.5 w-3.5" /> End now / refund</Btn>
  );
  if (source === "RAZORPAY") {
    return sub?.cancelAtPeriodEnd ? (
      <>
        <span className="self-center text-xs text-muted-foreground">Ends {fmtDay(sub.endsAt)}. Razorpay can't undo a cancel.</span>
        {endPaid}
      </>
    ) : (
      <>
        <Btn tone="danger" onClick={() => onPick("stripeCancel")}><XCircle className="h-3.5 w-3.5" /> Cancel at period end</Btn>
        {endPaid}
      </>
    );
  }
  if (source === "STRIPE") {
    return sub?.cancelAtPeriodEnd ? (
      <>
        <Btn onClick={() => onPick("stripeUndo")}><RotateCcw className="h-3.5 w-3.5" /> Undo cancel</Btn>
        {endPaid}
      </>
    ) : (
      <>
        <Btn tone="danger" onClick={() => onPick("stripeCancel")}><XCircle className="h-3.5 w-3.5" /> Cancel at period end</Btn>
        {endPaid}
      </>
    );
  }
  return (
    <>
      <Btn tone="primary" onClick={() => onPick("grant")}>
        <Gift className="h-3.5 w-3.5" /> {source === "FREE" ? "Give a plan" : source === "LAUNCH_OFFER" ? "Give a plan instead" : "Give another plan"}
      </Btn>
      {!tester && (source === "ADMIN_GRANT" || source === "LAUNCH_OFFER") && (
        <>
          <Btn onClick={() => onPick("endDate")}><CalendarClock className="h-3.5 w-3.5" /> Change end date</Btn>
          <Btn tone="danger" onClick={() => onPick("endNow")}><XCircle className="h-3.5 w-3.5" /> End now</Btn>
        </>
      )}
      {tester ? (
        <Btn tone="danger" onClick={() => onPick("testerOff")}><FlaskConical className="h-3.5 w-3.5" /> Stop test user</Btn>
      ) : (
        <Btn onClick={() => onPick("testerOn")}><FlaskConical className="h-3.5 w-3.5" /> Make test user</Btn>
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
        <label className="block">
          <span className="text-xs font-medium text-muted-foreground">Plan</span>
          <Select
            label="Plan"
            value={planKey}
            onChange={setPlanKey}
            className="mt-1 w-full text-sm"
            options={[
              ...GRANTABLE.map((k) => ({
                value: k as string,
                label: ON_SALE.includes(k) ? PLAN_LABEL[k] : `${PLAN_LABEL[k]} (coming soon)`,
              })),
              ...added.map((p) => ({ value: p.key, label: `${p.name} (works like ${p.base}${p.soon ? ", coming soon" : ""})` })),
            ]}
          />
          {comingSoon && (
            <span className="mt-1 block text-xs text-muted-foreground">
              Not on sale yet: they get its limits early. To try features still in testing, use Make test user.
            </span>
          )}
        </label>
        <div>
          <span className="text-xs font-medium text-muted-foreground">Until</span>
          <input type="date" className={`${inputCls} mt-1`} value={endsOn} min={tomorrow()} disabled={noEnd} onChange={(e) => setEndsOn(e.target.value)} required={!noEnd} />
          <label className="mt-2 flex items-center gap-2 text-xs">
            <input type="checkbox" checked={noEnd} onChange={(e) => setNoEnd(e.target.checked)} /> No end date
          </label>
          <p className="mt-1 text-xs text-muted-foreground">On that day they go back to Free and get an email saying so.</p>
        </div>
        <label className="block">
          <span className="text-xs font-medium text-muted-foreground">Note (only admins see it)</span>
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
  const [mode, setMode] = useState<"NONE" | "FULL" | "PART">("NONE");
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
  const refundNow = mode === "FULL" ? refundable : mode === "PART" ? (partOk ? partMinor : 0) : 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "PART" && !partOk) {
      setErr(`Enter an amount above 0 and up to ${money(refundable, cur)}.`);
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const r = await adminApi.endPaidNow(sub.userId, {
        refund: mode,
        amount: mode === "PART" ? partMinor : null,
        note: note.trim() || null,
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

  const choice = (value: "NONE" | "FULL" | "PART", label: React.ReactNode, disabled = false) => (
    <label className={`flex items-start gap-2 rounded-lg border px-3 py-2 ${mode === value ? "border-primary bg-primary/5" : ""} ${disabled ? "opacity-50" : "cursor-pointer"}`}>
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

        <div className="rounded-lg border bg-muted/30 px-3 py-2">
          <div className="text-xs font-medium text-muted-foreground">Last payment</div>
          {payment === undefined && !loadErr && <div className="mt-1 text-muted-foreground">Asking {by}…</div>}
          {loadErr && <div className="mt-1"><ErrorBox message={loadErr} onRetry={load} /></div>}
          {payment === null && !loadErr && <div className="mt-1">None found on this subscription: there's nothing to refund here.</div>}
          {payment && (
            <div className="mt-1 break-words">
              {money(payment.amountPaid, payment.currency)}
              {payment.paidAt ? ` on ${fmtDay(payment.paidAt)}` : ""}
              {payment.alreadyRefunded > 0 && ` · ${money(payment.alreadyRefunded, payment.currency)} already refunded`}
              <span className="block font-mono text-xs text-muted-foreground">{payment.reference}</span>
            </div>
          )}
        </div>

        <fieldset className="space-y-2">
          <legend className="mb-1 text-xs font-medium text-muted-foreground">Refund</legend>
          {choice("NONE", "No refund")}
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
          {mode !== "NONE" && (
            <p className="text-xs text-muted-foreground">
              Goes back to the {by === "Razorpay" ? "card, UPI or bank account" : "card"} they paid with, from your {by} balance:{" "}
              {by === "Razorpay" ? "usually 5–7 working days" : "usually 5–10 days"}. One refund per payment from here; any
              further refund is made in the {by} dashboard.
            </p>
          )}
        </fieldset>

        <label className="block">
          <span className="text-xs font-medium text-muted-foreground">Why (only admins see it)</span>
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
          <Btn type="submit" tone="danger" busy={busy} disabled={!sure || (mode === "PART" && !partOk) || payment === undefined}>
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
            <div role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-amber-800 dark:text-amber-200">
              {preview.blockedBecause}
            </div>
          ) : (
            <>
              <div>
                <h3 className="text-xs font-medium text-muted-foreground">Deleted</h3>
                <ul className="mt-1 divide-y rounded-lg border" aria-label="What is deleted">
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
                <span className="text-xs font-medium text-muted-foreground">
                  Type their email to confirm: <span className="break-all font-mono text-foreground">{email}</span>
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
          <span className="text-xs font-medium text-muted-foreground">New end date</span>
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
    ["Outreach emails", u.outreach],
    ["Resumes saved (mail + upload)", u.resumeSaves ?? u.bulkIngest],
    ["Interviews", u.interviewSchedule],
  ];
  const resets = (m?: Metric) => {
    if (!m) return undefined;
    const per = m.period ? words(m.period).toLowerCase() : "";
    return [per, m.resetsAt ? `resets ${fromNow(m.resetsAt)}` : ""].filter(Boolean).join(" · ") || undefined;
  };
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map(([label, m]) => (m ? <UsageBar key={label} label={label} used={m.used} max={m.max} note={resets(m)} /> : null))}
      {u.jobsPerMonth !== undefined && <UsageBar label="Hiring jobs this month" used={u.jobsThisMonth || 0} max={u.jobsPerMonth || 0} note={`${u.jobsRunning || 0} running of ${u.maxConcurrentJobs || 0} at a time`} />}
      {u.maxGrants !== undefined && <UsageBar label="Mailboxes" used={u.activeGrants || 0} max={u.maxGrants || 0} />}
    </div>
  );
}
