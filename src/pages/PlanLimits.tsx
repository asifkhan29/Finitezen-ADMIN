import { Explain } from "@/components/admin/guide";
import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Pill, Section } from "@/components/admin/primitives";
import {
  adminApi,
  type PlanLimitCell,
  type PlanLimitLine,
  type PlanLimitsView,
  type PlanLimitVersion,
} from "@/components/admin/api/adminApi";
import { Btn, Confirm, ErrorBox, fmtDate, inputCls, Loading, PageTitle, useLoad, useToast } from "@/components/admin/kit";

/* PLAN LIMITS: every number each kind of account gets, hiring agent included.
   The code's numbers are the defaults; a number saved here replaces one on
   every server within ten seconds, with no deploy - the quota checks, the
   plan cards, ANIE and the agent all read it. The server checks every number
   again (whole, in range, making sense with the others) and saves nothing if
   one is wrong.

   WHAT'S LISTED (the server decides): the pricing sheet's plans and test
   users; a retired plan (Lite, Company, Agency Elite) only while someone is
   on it, shown apart; Free after its first month and Starter at the India
   price only while credits are off. With credits on, the limits credits
   replace (CVs, searches, emails, interviews, ANIE) are folded away under
   each group: they apply again only if credits are turned off. The page
   says so at the top, so the team knows which numbers still matter: the
   caps credits don't pay for (mailboxes, sign-ins, ZIP size, autopilot). */

const GROUPS = ["Recruiter", "Hiring agent"] as const;

const fmt = (n: number) => n.toLocaleString("en-US");

/** The shared input look, at a fixed width (inputCls is full width). */
const numberInput = `${inputCls.replace("w-full ", "")} w-36 text-right tabular-nums`;

function name(line: PlanLimitLine) {
  return line.per ? `${line.label} ${line.per}` : line.label;
}

function cellOf(line: PlanLimitLine, version: string): PlanLimitCell | undefined {
  return line.cells.find((c) => c.version === version);
}

/** What the admin typed: a number, blank for "back to the default", or what's wrong with it. */
function parse(text: string, line: PlanLimitLine): { value: number | null; error?: string } {
  const t = text.trim().replace(/[,\s]/g, "");
  if (t === "") return { value: null };
  if (!/^\d+$/.test(t)) return { value: null, error: "A whole number, please." };
  const n = Number(t);
  if (n < line.min || n > line.max) return { value: null, error: `Between ${fmt(line.min)} and ${fmt(line.max)}.` };
  return { value: n };
}

type Change = { line: PlanLimitLine; cell: PlanLimitCell; to: number | null };

/**
 * The changes typed for one version, as the server takes them: a number, or
 * null for back to the code's. Typing the default is the same as resetting,
 * so nothing is saved that only repeats the code.
 */
function pending(view: PlanLimitsView, version: string, typed: Record<string, string>) {
  const changes: Change[] = [];
  const errors: Record<string, string> = {};
  for (const line of view.limits) {
    const cell = cellOf(line, version);
    const text = typed[line.key];
    if (!cell || !cell.own || text === undefined) continue;
    const p = parse(text, line);
    if (p.error) {
      errors[line.key] = p.error;
      continue;
    }
    const to = p.value === null || p.value === cell.codeDefault ? null : p.value;
    const now = cell.changed ? cell.value : null;
    if (to !== now) changes.push({ line, cell, to });
  }
  return { changes, errors };
}

export function PlanLimits() {
  const { data, error, loading, reload, setData } = useLoad(() => adminApi.planLimits());
  const [version, setVersion] = useState("FREELANCER_PRO");
  const [typed, setTyped] = useState<Record<string, Record<string, string>>>({});
  const [confirming, setConfirming] = useState(false);
  const toast = useToast();

  if (loading && !data) return <Loading label="Loading plan limits…" />;
  if (error && !data) return <ErrorBox message={`Couldn't load the plan limits. ${error}`} onRetry={reload} />;
  if (!data) return null;

  const v = data.versions.find((x) => x.key === version) ?? data.versions[0];
  const current = typed[v.key] ?? {};
  const { changes, errors } = pending(data, v.key, current);
  const type = (key: string, text: string) => setTyped((t) => ({ ...t, [v.key]: { ...(t[v.key] ?? {}), [key]: text } }));
  const discard = () => setTyped((t) => ({ ...t, [v.key]: {} }));
  const unsaved = (key: string) => pending(data, key, typed[key] ?? {}).changes.length > 0;
  const bad = Object.keys(errors).length > 0;
  const creditsOn = !!data.creditsOn;
  const listed = data.versions.filter((x) => !x.retired);
  const retired = data.versions.filter((x) => x.retired);
  const chip = (x: PlanLimitVersion) => {
    const on = x.key === v.key;
    return (
      <button
        key={x.key}
        type="button"
        role="radio"
        aria-checked={on}
        data-version={x.key}
        onClick={() => setVersion(x.key)}
        className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
          on ? "border-primary bg-accent text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
        }`}
      >
        {x.label}
        {x.retired && x.people != null && <span className="text-muted-foreground">· {fmt(x.people)} on it</span>}
        {x.changed > 0 && <Pill tone="info">{x.changed} changed</Pill>}
        {unsaved(x.key) && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" title="Not saved yet" />}
      </button>
    );
  };
  const row = (line: PlanLimitLine) => {
    const cell = cellOf(line, v.key);
    if (!cell) return null;
    const text = current[line.key];
    const shown = text ?? fmt(cell.value);
    const err = errors[line.key];
    const id = `limit-${line.key}`;
    const atDefault = !cell.changed && (text === undefined || parse(text, line).value === null || parse(text, line).value === cell.codeDefault);
    return (
      <li key={line.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3" data-limit={line.key}>
        <label htmlFor={id} className="min-w-[14rem] flex-1 text-sm">
          {name(line)}
          {(!cell.own || cell.changed || cell.value !== cell.codeDefault) && (
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {!cell.own
                ? `Same as ${v.followsLabel}: change it there.`
                : cell.changed
                  ? `You changed this. It was ${fmt(cell.codeDefault)}.`
                  : `Follows another limit. Normally ${fmt(cell.codeDefault)}.`}
            </span>
          )}
        </label>
        {cell.own ? (
          <div className="flex items-center gap-2">
            <input
              id={id}
              inputMode="numeric"
              aria-invalid={!!err}
              aria-describedby={err ? `${id}-err` : undefined}
              value={shown}
              onChange={(e) => type(line.key, e.target.value)}
              placeholder={fmt(cell.codeDefault)}
              className={`${numberInput} ${err ? "border-red-500/60" : ""}`}
            />
            <Btn
              type="button"
              aria-label={`${name(line)}: back to the default, ${fmt(cell.codeDefault)}`}
              title={`Back to the default (${fmt(cell.codeDefault)})`}
              disabled={atDefault}
              onClick={() => type(line.key, "")}
              className="px-2"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Btn>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span className="w-36 px-3 text-right text-sm tabular-nums text-muted-foreground">{fmt(cell.value)}</span>
            <span aria-hidden className="w-8" />
          </div>
        )}
        {err && (
          <p id={`${id}-err`} className="w-full text-right text-xs text-red-700 dark:text-red-400">
            {err}
          </p>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-4 pb-20">
      <PageTitle title="Plan limits" />

      <Explain title="What these limits cover">
        <p>
          These are the caps each plan has on things credits don't pay for: connected mailboxes, team sign-ins, CVs in
          one ZIP upload and how much the hiring autopilot may do. They always apply.
        </p>
        <p>
          The older per-day and per-month allowances for CVs, searches, emails, interviews and ANIE come from before
          credits. They apply only while credits are turned off on the Credits page
          {creditsOn ? ", so for now they're folded away under each group." : "."}
        </p>
      </Explain>

      <div role="radiogroup" aria-label="Which kind of account" className="space-y-2" data-versions>
        <div className="flex flex-wrap gap-2">{listed.map(chip)}</div>
        {retired.length > 0 && (
          <div className="flex flex-wrap items-center gap-2" data-retired-versions>
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">No longer sold</span>
            {retired.map(chip)}
          </div>
        )}
      </div>

      <VersionNote v={v} />

      {GROUPS.map((group) => {
        const lines = data.limits.filter((line) => line.group === group);
        const applying = lines.filter((line) => !(creditsOn && line.paidInCredits));
        const byCredits = lines.filter((line) => creditsOn && line.paidInCredits);
        return (
          <Section key={group} title={group}>
            <ul className="divide-y" data-group={group}>
              {applying.map((line) => row(line))}
            </ul>
            {byCredits.length > 0 && (
              <details className="border-t" data-paid-in-credits={group}>
                <summary className="cursor-pointer px-4 py-2.5 text-xs font-medium text-muted-foreground hover:text-foreground">
                  Paid in credits now ({byCredits.length}): used only if credits are turned off
                </summary>
                <ul className="divide-y border-t opacity-80">{byCredits.map((line) => row(line))}</ul>
              </details>
            )}
          </Section>
        );
      })}

      <Compare view={data} />

      <Explain title="What happens when you lower a limit">
        <p>
          Nothing is taken back: someone already over it just can't use more until it resets, and mailboxes already connected
          stay connected. Plans you add on the Plans page use the limits of the plan they're based on. Every change is recorded.
        </p>
      </Explain>

      {(changes.length > 0 || bad) && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur" data-savebar>
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
            <span className="text-sm">
              {bad
                ? "Fix the number marked in red to save."
                : `${changes.length === 1 ? "1 change" : `${changes.length} changes`} to ${v.label}, not saved yet.`}
            </span>
            <div className="flex gap-2">
              <Btn type="button" onClick={discard}>
                Discard
              </Btn>
              <Btn type="button" tone="primary" disabled={bad || changes.length === 0} onClick={() => setConfirming(true)}>
                Save…
              </Btn>
            </div>
          </div>
        </div>
      )}

      {confirming && (
        <Confirm
          title={`Change ${v.label}'s limits?`}
          body={
            <div className="space-y-3">
              <ul className="space-y-1" data-changes>
                {changes.map((c) => (
                  <li key={c.line.key} className="flex justify-between gap-4">
                    <span>{name(c.line)}</span>
                    <span className="tabular-nums text-foreground">
                      {fmt(c.cell.value)} → {c.to === null ? `${fmt(c.cell.codeDefault)} (default)` : fmt(c.to)}
                    </span>
                  </li>
                ))}
              </ul>
              <p>{whoGetsIt(v, data.versions)} It applies within ten seconds.</p>
            </div>
          }
          confirmLabel="Save"
          onConfirm={() =>
            adminApi.setPlanLimits(v.key, Object.fromEntries(changes.map((c) => [c.line.key, c.to]))).then((next) => {
              setData(next);
              discard();
              toast.show(`${v.label}'s limits are saved.`);
            })
          }
          onClose={() => setConfirming(false)}
        />
      )}
      {toast.node}
    </div>
  );
}

/** Who a change to this version reaches, in plain words. */
function whoGetsIt(v: PlanLimitVersion, all: PlanLimitVersion[]) {
  if (v.key === "FREE_AFTER_TRIAL") return "Every Free account past its first month gets these numbers.";
  if (v.key === "FREELANCER_PRO_IN") return "Every Starter account paying the India price gets these numbers.";
  if (v.key === "TEST") return "Every test user gets these numbers.";
  const followers = all.filter((x) => x.follows === v.key).map((x) => x.label);
  return `Every ${v.label} account gets these numbers${
    followers.length ? `, and ${followers.join(", ")} too wherever it doesn't set its own` : ""
  }.`;
}

function VersionNote({ v }: { v: PlanLimitVersion }) {
  return (
    <p className="text-xs text-muted-foreground" data-version-note>
      {v.follows
        ? `${v.label} sets only the numbers you can edit below; the rest are ${v.followsLabel}'s. `
        : ""}
      {v.changed > 0
        ? `${v.changed === 1 ? "1 limit" : `${v.changed} limits`} changed${v.updatedBy ? ` by ${v.updatedBy}` : ""}${
            v.updatedAt ? ` on ${fmtDate(v.updatedAt)}` : ""
          }.`
        : "Every number is the default."}
    </p>
  );
}

/**
 * Every plan side by side: what's in use now, changed ones marked. With
 * credits on, the limits credits pay for are left out (December 2026): they
 * do nothing until credits are turned off, and only made the table long.
 */
function Compare({ view }: { view: PlanLimitsView }) {
  const shown = (line: PlanLimitsView["limits"][number]) => !(view.creditsOn && line.paidInCredits);
  const hidden = view.limits.filter((line) => !shown(line)).length;
  return (
    <Section title="All plans side by side">
      {hidden > 0 && (
        <p className="px-4 pb-2 text-xs text-muted-foreground">
          Only the limits that apply now. {hidden} more are paid in credits, so they apply only if credits are turned off.
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-xs" data-compare>
          <thead className="bg-muted text-muted-foreground">
            <tr>
              <th scope="col" className="sticky left-0 min-w-[15rem] bg-muted px-3 py-2 text-left align-bottom font-medium">
                Limit
              </th>
              {view.versions.map((x) => (
                <th key={x.key} scope="col" className="min-w-[5.5rem] px-3 py-2 text-right align-bottom font-medium">
                  {x.label}
                  {x.retired && <span className="block text-xs font-normal">retired</span>}
                </th>
              ))}
            </tr>
          </thead>
          {GROUPS.map((group) => (
            <tbody key={group} className="divide-y">
              <tr>
                <th colSpan={view.versions.length + 1} scope="colgroup" className="bg-card px-3 pb-1 pt-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {group}
                </th>
              </tr>
              {view.limits
                .filter((line) => line.group === group && shown(line))
                .map((line) => (
                  <tr key={line.key}>
                    <th scope="row" className="sticky left-0 min-w-[15rem] bg-card px-3 py-1.5 text-left font-normal">
                      {name(line)}
                    </th>
                    {line.cells.map((c) => (
                      <td
                        key={c.version}
                        className={`whitespace-nowrap px-3 py-1.5 text-right tabular-nums ${c.own ? "" : "text-muted-foreground"} ${c.changed ? "font-semibold text-foreground" : ""}`}
                        title={c.changed ? `Changed from ${fmt(c.codeDefault)}` : c.own ? undefined : "Follows its plan"}
                      >
                        {fmt(c.value)}
                        {c.changed && <span className="sr-only"> (changed from {fmt(c.codeDefault)})</span>}
                        {c.changed && <span aria-hidden className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-blue-500 align-middle" />}
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          ))}
        </table>
      </div>
    </Section>
  );
}
