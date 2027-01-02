import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { COUNTRY_NAME, Person, SearchInput, Section } from "@/components/admin/primitives";
import { adminApi, PLAN_FILTERS, planCodeOf, planFilterLabel, RETIRED, type Registration } from "@/components/admin/api/adminApi";
import { adminHrApi } from "@/components/admin/api/adminHrService";
import { DataTable, ErrorBox, fmtDate, fmtDay, fromNow, Loading, num, PlanPill, sourceName, StatusDot, Toolbar, useLoad, useToast } from "@/components/admin/kit";
import { Choices } from "@/components/admin/strip";
import { LiveDot } from "./LiveNow";

type Row = Registration & { suspended: boolean };

const joinedWithin = (u: Row, days: number) => !!u.joinedAt && Date.now() - new Date(u.joinedAt).getTime() < days * 86400000;

/** When they last used the app; an older server only knows the sign-in. */
const lastActive = (u: Row) => u.lastActiveAt ?? u.lastSignInAt;

/** Which people a choice shows. */
const SHOW: { value: string; label: string; is: (u: Row) => boolean }[] = [
  { value: "all", label: "Everyone", is: () => true },
  { value: "week", label: "New this week", is: (u) => joinedWithin(u, 7) },
  { value: "month", label: "New this month", is: (u) => joinedWithin(u, 30) },
  { value: "live", label: "Live now", is: (u) => !!u.live },
  { value: "active", label: "Active this week", is: (u) => !!lastActive(u) && Date.now() - new Date(lastActive(u)!).getTime() < 7 * 86400000 },
  { value: "unfinished", label: "Didn't finish signing up", is: (u) => !u.emailVerified },
  { value: "suspended", label: "Suspended", is: (u) => u.suspended },
];

const planOf = (u: Row) => planCodeOf(u.planKey || "FREE");

/** Everyone who has an account: plan, how they signed up, when they last used the app, suspended or not. */
export function Users() {
  const [q, setQ] = useState("");
  const [plan, setPlan] = useState("All");
  const [show, setShow] = useState("all");
  const toast = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  // A message from the page that sent us here (e.g. "Account deleted."), shown once.
  const notice = (location.state as { notice?: unknown } | null)?.notice;
  useEffect(() => {
    if (typeof notice !== "string" || !notice) return;
    toast.show(notice);
    navigate(location.pathname + location.search, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notice]);

  const { data, error, loading, reload } = useLoad<Row[]>(async () => {
    const [regs, hr] = await Promise.all([
      adminApi.registrations({}),
      adminHrApi.getUsers().catch(() => []), // only for Active / Suspended
    ]);
    const status = new Map(hr.map((u) => [u.id, u.status]));
    return regs.map((r) => ({ ...r, suspended: status.get(r.userId) === "Suspended" }));
  }, []);

  const found = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data || []).filter((u) => !term || `${u.email} ${u.name || ""} ${u.userId}`.toLowerCase().includes(term));
  }, [data, q]);
  const showIs = SHOW.find((s) => s.value === show)!.is;
  const ofPlan = (key: string) => (u: Row) => key === "All" || planOf(u) === key;
  const rows = found.filter((u) => showIs(u) && ofPlan(plan)(u));

  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
  if (loading && !data) return <Loading label="Loading accounts…" />;

  // Each choice says how many it would show, with the other choice and the search as they are.
  const planCount = (key: string) => found.filter((u) => showIs(u) && ofPlan(key)(u)).length;
  return (
    <>
      {error && <ErrorBox message={error} onRetry={reload} />}
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Name, email or id" />
        <Choices
          label="Show"
          value={show}
          onChange={setShow}
          options={SHOW.map((s) => ({ value: s.value, label: s.label, n: found.filter((u) => s.is(u) && ofPlan(plan)(u)).length }))}
        />
        <Choices
          label="Plan"
          value={plan}
          onChange={setPlan}
          options={[
            { value: "All", label: "Every plan" },
            // An old plan only while someone is on it.
            ...PLAN_FILTERS.filter((k) => k === plan || !(RETIRED as string[]).includes(k) || (data || []).some((u) => planOf(u) === k)).map((k) => ({
              value: k,
              label: planFilterLabel(k),
              n: planCount(k),
            })),
          ]}
        />
      </Toolbar>

      <Section title={`${num(rows.length)} ${rows.length === 1 ? "person" : "people"}`}>
        <DataTable
          rows={rows}
          keyOf={(u) => u.userId}
          onOpen={(u) => navigate(`/users/${u.userId}`)}
          empty="No one matches. Try another choice, or clear the search."
          what="people"
          cols={[
            {
              label: "Person",
              lead: true,
              cell: (u) => (
                <Link to={`/users/${u.userId}`} className="block hover:underline">
                  <Person name={u.name} email={u.email} />
                </Link>
              ),
            },
            {
              label: "Plan",
              cell: (u) => (
                <>
                  <PlanPill planKey={u.planKey} name={u.planName} />
                  {((u.planSource && u.planSource !== "FREE") || u.planEndsAt) && (
                    <div className="mt-1 text-xs text-muted-foreground">
                      {/* The date stays in one piece when the line is too long. */}
                      {u.planSource && u.planSource !== "FREE" && <span className="inline-block">{sourceName(u.planSource)}{u.planEndsAt && ","}</span>}{" "}
                      {u.planEndsAt && <span className="inline-block">ends {fmtDay(u.planEndsAt)}</span>}
                    </div>
                  )}
                </>
              ),
            },
            {
              label: "Last active",
              cell: (u) => (
                <>
                  <div title={fmtDate(lastActive(u))}>{u.live ? <LiveDot /> : lastActive(u) ? fromNow(lastActive(u)) : "Never"}</div>
                  <div className="text-xs text-muted-foreground">
                    {u.live ? u.liveOn : u.lastSignInAt ? `Signed in ${fromNow(u.lastSignInAt)}` : "Never signed in"}
                  </div>
                </>
              ),
            },
            {
              label: "Joined",
              cell: (u) => (
                <>
                  <div>{fmtDay(u.joinedAt)}</div>
                  <div className="text-xs text-muted-foreground">
                    {[u.country && (COUNTRY_NAME[u.country as keyof typeof COUNTRY_NAME] || u.country), u.signedUpWith === "GOOGLE" ? "with Google" : "with email"].filter(Boolean).join(", ")}
                    {!u.emailVerified && <span className="font-medium text-amber-700 dark:text-amber-400">, not finished</span>}
                  </div>
                  {u.hiringCountry && (
                    <div className="text-xs text-muted-foreground">
                      Hires in {COUNTRY_NAME[u.hiringCountry as keyof typeof COUNTRY_NAME] || u.hiringCountry}
                    </div>
                  )}
                </>
              ),
            },
            { label: "Mailboxes", right: true, cell: (u) => num(u.mailboxes) },
            { label: "Account", cell: (u) => <StatusDot ok={!u.suspended} label={u.suspended ? "Suspended" : "Active"} /> },
          ]}
        />
      </Section>
      {toast.node}
    </>
  );
}
