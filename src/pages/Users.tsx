import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { CountryPill, SearchInput, Section, Td, Th } from "@/components/admin/primitives";
import { adminApi, PLAN_FILTERS, PLAN_LABEL, planCodeOf } from "@/components/admin/api/adminApi";
import { adminHrApi } from "@/components/admin/api/adminHrService";
import { Empty, ErrorBox, fmtDay, fromNow, Loading, num, PageTitle, PlanPill, Select, SourcePill, StatusDot, useLoad, useToast } from "@/components/admin/kit";

/** Everyone who has an account: plan, how they signed up, last sign-in, suspended or not. */
export function Users() {
  const [q, setQ] = useState("");
  const [days, setDays] = useState("0");
  const [plan, setPlan] = useState("All");
  const [state, setState] = useState("All");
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

  const { data, error, loading, reload } = useLoad(async () => {
    const [regs, hr] = await Promise.all([
      adminApi.registrations({ days: Number(days) || undefined }),
      adminHrApi.getUsers().catch(() => []), // only for Active / Suspended
    ]);
    const status = new Map(hr.map((u) => [u.id, u.status]));
    return regs.map((r) => ({ ...r, suspended: status.get(r.userId) === "Suspended" }));
  }, [days]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data || []).filter((u) => {
      if (term && !`${u.email} ${u.name || ""} ${u.userId}`.toLowerCase().includes(term)) return false;
      if (plan !== "All" && planCodeOf(u.planKey || "FREE") !== plan) return false;
      if (state === "suspended" && !u.suspended) return false;
      if (state === "unfinished" && u.emailVerified) return false;
      if (state === "online" && !u.activeSessions) return false;
      return true;
    });
  }, [data, q, plan, state]);

  return (
    <div className="space-y-4">
      <PageTitle title="Users" sub={data ? `${rows.length} of ${data.length} accounts` : "Everyone with an account"}>
        <SearchInput value={q} onChange={setQ} placeholder="Name, email or id" />
        <Select
          label="Plan"
          value={plan}
          onChange={setPlan}
          options={[{ value: "All", label: "Every plan" }, ...PLAN_FILTERS.map((k) => ({ value: k, label: k === "TEST" ? "Test users" : PLAN_LABEL[k] }))]}
        />
        <Select
          label="Show"
          value={state}
          onChange={setState}
          options={[
            { value: "All", label: "Everyone" },
            { value: "online", label: "Signed in now" },
            { value: "unfinished", label: "Sign-up not finished" },
            { value: "suspended", label: "Suspended" },
          ]}
        />
        <Select
          label="Joined"
          value={days}
          onChange={setDays}
          options={[
            { value: "0", label: "Joined any time" },
            { value: "7", label: "Joined last 7 days" },
            { value: "30", label: "Joined last 30 days" },
            { value: "90", label: "Joined last 90 days" },
          ]}
        />
      </PageTitle>

      {error && <ErrorBox message={error} onRetry={reload} />}

      <Section title="Accounts">
        {loading && !data ? (
          <Loading label="Loading accounts…" />
        ) : rows.length === 0 ? (
          <Empty>No account matches.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <Th>Person</Th>
                  <Th>Plan</Th>
                  <Th>Joined</Th>
                  <Th>Last sign-in</Th>
                  <Th>Mailboxes</Th>
                  <Th>Account</Th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((u) => (
                  <tr key={u.userId} className="transition-colors hover:bg-muted/30">
                    <Td>
                      <Link to={`/users/${u.userId}`} className="font-medium hover:underline">
                        {u.name || u.email}
                      </Link>
                      <div className="max-w-[240px] truncate text-[11px] text-muted-foreground" title={u.email}>{u.email}</div>
                      <div className="mt-1"><CountryPill c={u.country || undefined} /></div>
                    </Td>
                    <Td>
                      <div className="flex flex-col items-start gap-1">
                        <PlanPill planKey={u.planKey} name={u.planName} />
                        {u.planSource && u.planSource !== "FREE" && <SourcePill source={u.planSource} />}
                        {u.planEndsAt && <span className="text-[11px] text-muted-foreground">ends {fmtDay(u.planEndsAt)}</span>}
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap">
                      <div className="tabular-nums">{fmtDay(u.joinedAt)}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {u.signedUpWith === "GOOGLE" ? "Google" : "Email code"}
                        {!u.emailVerified && <span className="text-amber-600 dark:text-amber-400"> · not finished</span>}
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap">
                      <div>{u.lastSignInAt ? fromNow(u.lastSignInAt) : "Never"}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {num(u.signIns30d)} in 30 days{u.activeSessions ? ` · ${u.activeSessions} signed in now` : ""}
                      </div>
                    </Td>
                    <Td className="tabular-nums">{num(u.mailboxes)}</Td>
                    <Td>
                      <StatusDot ok={!u.suspended} label={u.suspended ? "Suspended" : "Active"} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      {toast.node}
    </div>
  );
}
