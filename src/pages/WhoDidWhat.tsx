import { useState } from "react";
import { Link } from "react-router-dom";
import { CountryPill, Section } from "@/components/admin/primitives";
import { adminGrowthApi, PERIODS, type GrowthRow, type ListId, type Period, type Sum } from "@/components/admin/api/adminGrowthApi";
import { DataTable, ErrorBox, fmtDate, Loading, money, num, useLoad } from "@/components/admin/kit";
import { Choices } from "@/components/admin/strip";

/** Rupees and dollars side by side, never added together. */
export const sums = (all: Sum[]) => all.map((s) => money(s.amountMinor, s.currency).replace(/\.00$/, "")).join(" + ");

type ListInfo = { id: ListId; label: string; what: string; when: string; empty: string; now?: boolean; pays?: boolean };

/** Every list, in the order people move through. `now`: about this moment, whatever the period. */
const LISTS: ListInfo[] = [
  { id: "signups", label: "Signed up", what: "New accounts.", when: "Signed up", empty: "Nobody signed up in this period." },
  { id: "here", label: "Used the app", what: "Signed in, or came back while still signed in.", when: "Last here", empty: "Nobody was here in this period." },
  { id: "trialStarted", label: "Started the trial", what: "Finished their profile and got the 7-day free trial.", when: "Started", empty: "No trial started in this period." },
  { id: "trialEnding", label: "On the trial now", what: "Their trial is running and they haven't paid. The one that ends first is on top.", when: "Trial ends", empty: "Nobody is on the trial now.", now: true },
  { id: "trialEnded", label: "Trial over, not paid", what: "Their 7 days ended and they never paid. Good people to write to.", when: "Trial ended", empty: "No trial ended without a payment in this period." },
  { id: "trialPaid", label: "Trial to paid", what: "They had the trial, then paid for the first time.", when: "First paid", empty: "Nobody went from the trial to paying in this period.", pays: true },
  { id: "paid", label: "Paid", what: "Every real payment, first ones and later ones. Test payments and full refunds are left out.", when: "Paid", empty: "No payments in this period.", pays: true },
  { id: "leaving", label: "Won't renew", what: "They pay now, and cancelled for the end of the period.", when: "Plan ends", empty: "Nobody who pays has cancelled.", now: true },
  { id: "noTrial", label: "Signed up, no trial", what: "They signed up in this period and haven't started the free trial.", when: "Signed up", empty: "Everyone who signed up in this period started the trial or paid." },
  { id: "unfinished", label: "Didn't finish signing up", what: "They asked for an email code and never entered it.", when: "Asked", empty: "Everyone finished signing up." },
];

/** Who signed up, was here, tried and paid: pick a period, then press a number to see the people. */
export function WhoDidWhat() {
  const [period, setPeriod] = useState<Period>("today");
  const [open, setOpen] = useState<ListId>("signups");
  const { data, error, loading, reload } = useLoad(() => adminGrowthApi.people(period), [period]);
  const list = LISTS.find((l) => l.id === open)!;
  const rows = data?.lists[open] ?? [];

  return (
    <>
      <Choices label="Show" value={period} onChange={(v) => setPeriod(v as Period)} options={PERIODS} />
      {error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : !data ? (
        <Loading label="Loading the people…" />
      ) : (
        <div className={`space-y-4 transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" role="group" aria-label="Choose a list">
            {LISTS.map((l) => (
              <button
                key={l.id}
                type="button"
                aria-pressed={open === l.id}
                data-list={l.id}
                onClick={() => setOpen(l.id)}
                className={`px-card flex flex-col p-4 text-left transition-shadow hover:shadow-md ${open === l.id ? "ring-2 ring-primary" : ""}`}
              >
                <span className="text-sm font-medium leading-snug text-muted-foreground">{l.label}</span>
                <span className="mt-auto pt-1 text-2xl font-semibold tabular-nums tracking-[-0.03em]">{num(data.counts[l.id])}</span>
                <span className="min-h-4 text-xs text-muted-foreground">
                  {l.id === "paid" && data.money.length > 0 ? sums(data.money) : l.now ? "right now" : ""}
                </span>
              </button>
            ))}
          </div>
          <Section title={list.label} sub={list.what}>
            <DataTable<GrowthRow>
              key={open + period}
              rows={rows}
              keyOf={(r, i) => `${r.userId}-${i}`}
              empty={list.empty}
              what="lines"
              cols={[
                {
                  label: "Who",
                  lead: true,
                  cell: (r) => (
                    <Link to={`/users/${encodeURIComponent(r.userId)}`} className="break-words font-semibold hover:underline">{r.email}</Link>
                  ),
                },
                { label: list.when, cell: (r) => fmtDate(r.at) },
                ...(list.pays ? [{ label: "Amount", right: true, cell: (r: GrowthRow) => money(r.amountMinor, r.currency) }] : []),
                { label: "More", cell: (r) => r.note || "—" },
                { label: "Came from", cell: (r) => r.from || "Not known" },
                { label: "Country", cell: (r) => <CountryPill c={r.country} /> },
              ]}
            />
          </Section>
        </div>
      )}
    </>
  );
}
