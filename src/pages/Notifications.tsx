import { useState } from "react";
import { Bell, Mail, RotateCcw } from "lucide-react";

import { Pill, Section } from "@/components/admin/primitives";
import {
  adminApi,
  type NotificationRow,
  type NotificationSetting,
} from "@/components/admin/api/adminApi";
import { Btn, ErrorBox, inputCls, Loading, PageTitle, Select, num, useLoad, useToast } from "@/components/admin/kit";

/**
 * ADMIN → NOTIFICATIONS. For each kind: in the app's bell, by email, or both;
 * how often; when (the reminders); and to which plans. Saved per kind, audited.
 */

const GROUPS: { key: NotificationRow["group"]; title: string }[] = [
  { key: "CREDITS", title: "Credits and top-ups" },
  { key: "HIRING", title: "Hiring jobs" },
  { key: "FEEDBACK", title: "Staying in touch" },
];

const AUDIENCE_LABEL: Record<string, string> = {
  FREE: "Free",
  STARTER: "Starter",
  GROWTH: "Growth",
  AGENCY: "Agency",
  TESTERS: "Testers",
};

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;

function Toggle({ on, onChange, label, icon }: { on: boolean; onChange: (v: boolean) => void; label: string; icon: React.ReactNode }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition ${
        on ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "text-muted-foreground hover:bg-muted"
      }`}
    >
      {icon}
      {label}: {on ? "on" : "off"}
    </button>
  );
}

function Row({ row, audiences, onSaved }: { row: NotificationRow; audiences: string[]; onSaved: (msg: string) => void }) {
  const [s, setS] = useState<NotificationSetting>(row.setting);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = JSON.stringify(s) !== JSON.stringify(row.setting);
  const everyone = s.audience.length === 0;

  const set = (patch: Partial<NotificationSetting>) => setS((prev) => ({ ...prev, ...patch }));
  const toggleAudience = (a: string) => {
    const current = everyone ? [...audiences] : s.audience;
    const next = current.includes(a) ? current.filter((x) => x !== a) : [...current, a];
    set({ audience: next.length === audiences.length ? [] : next });
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = await adminApi.saveNotification(row.type, s);
      setS(saved);
      row.setting = saved;
      onSaved(`Saved: ${row.label}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setBusy(true);
    setError(null);
    try {
      const d = await adminApi.resetNotification(row.type);
      setS(d);
      row.setting = d;
      onSaved(`Back to the default: ${row.label}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't reset.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 px-4 py-4" data-notification-type={row.type}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold">
            {row.label}{" "}
            {row.scheduled && <Pill tone="info">Reminder</Pill>} {s.inApp || s.email ? null : <Pill tone="warn">Off</Pill>}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">{row.description}</p>
        </div>
        <p className="text-xs text-muted-foreground">{num(row.sentLastWeek)} in the bell this week</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Toggle on={s.inApp} onChange={(v) => set({ inApp: v })} label="In the app" icon={<Bell className="h-3.5 w-3.5" />} />
        <Toggle on={s.email} onChange={(v) => set({ email: v })} label="Email" icon={<Mail className="h-3.5 w-3.5" />} />

        {row.scheduled ? (
          <>
            <Select
              label="How often"
              value={s.frequency ?? "DAILY"}
              onChange={(v) => set({ frequency: v as NotificationSetting["frequency"] })}
              options={[
                { value: "DAILY", label: "Every day" },
                { value: "WEEKLY", label: "Once a week" },
              ]}
            />
            {s.frequency === "WEEKLY" && (
              <Select
                label="Day"
                value={String(s.weekday)}
                onChange={(v) => set({ weekday: Number(v) })}
                options={WEEKDAYS.map((d, i) => ({ value: String(i + 1), label: d }))}
              />
            )}
            <Select
              label="Hour"
              value={String(s.hour)}
              onChange={(v) => set({ hour: Number(v) })}
              options={Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: `at ${hourLabel(h)}` }))}
            />
            <span className="text-xs text-muted-foreground">their local time</span>
          </>
        ) : (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            At most once every
            <input
              type="number"
              min={0}
              max={720}
              value={s.everyHours}
              onChange={(e) => set({ everyHours: Math.max(0, Math.min(720, Number(e.target.value) || 0)) })}
              className={`${inputCls} !w-20`}
              aria-label="Hours between two of these"
            />
            hours (0: no limit)
          </label>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-muted-foreground">Who gets it:</span>
        {audiences.map((a) => {
          const on = everyone || s.audience.includes(a);
          return (
            <button
              key={a}
              type="button"
              aria-pressed={on}
              onClick={() => toggleAudience(a)}
              className={`rounded-full border px-2.5 py-1 text-xs transition ${
                on ? "border-primary/50 bg-primary/10 font-medium" : "text-muted-foreground hover:bg-muted"
              }`}
            >
              {AUDIENCE_LABEL[a] ?? a}
            </button>
          );
        })}
        {everyone && <span className="text-xs text-muted-foreground">(everyone)</span>}
      </div>

      {error && <p className="text-xs text-red-600 dark:text-red-300">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Btn tone="primary" onClick={save} busy={busy} disabled={!changed}>
          Save
        </Btn>
        {row.custom && (
          <Btn onClick={reset} disabled={busy}>
            <RotateCcw className="h-3.5 w-3.5" /> Default
          </Btn>
        )}
        {row.setting.updatedBy && (
          <span className="self-center text-xs text-muted-foreground">Last changed by {row.setting.updatedBy}</span>
        )}
      </div>
    </div>
  );
}

export function Notifications() {
  const { data, error, loading, reload } = useLoad(() => adminApi.notifications(), []);
  const toast = useToast();

  return (
    <div className="space-y-5">
      <PageTitle
        title="Notifications"
        sub="What people are told, in the app's bell and by email: switch each kind on or off, say how often and when, and which plans get it."
      />
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : data ? (
        GROUPS.map((g) => {
          const rows = data.types.filter((t) => t.group === g.key);
          if (rows.length === 0) return null;
          return (
            <Section key={g.key} title={g.title}>
              <div className="divide-y">
                {rows.map((r) => (
                  <Row key={r.type} row={r} audiences={data.audiences} onSaved={toast.show} />
                ))}
              </div>
            </Section>
          );
        })
      ) : null}
      {toast.node}
    </div>
  );
}

export default Notifications;
