import { useEffect, useState } from "react";
import { Bell, Check, Mail, Megaphone, Pencil, Plus, RotateCcw, Send, Trash2 } from "lucide-react";

import { Pill, Section } from "@/components/admin/primitives";
import {
  adminApi,
  type Announcement,
  type AnnouncementDraft,
  type NotificationRow,
  type NotificationSetting,
  type TrialEmailRow,
  type DailyTipRow,
} from "@/components/admin/api/adminApi";
import {
  Btn,
  Confirm,
  Dialog,
  Empty,
  ErrorBox,
  fmtDate,
  inputCls,
  Loading,
  Select,
  num,
  useLoad,
  useToast,
} from "@/components/admin/kit";
import { Page } from "@/components/admin/page";
import { PAGES } from "@/components/admin/pages";
import { Choices } from "@/components/admin/strip";
import { WelcomeEmails } from "./WelcomeEmails";

/**
 * ADMIN → NOTIFICATIONS.
 *
 *   Your notifications   ones the admin writes: to everyone or the plans picked,
 *                        in the bell and/or by email. Drafts first, sent once;
 *                        after sending the words can still change (in every bell)
 *                        and it can be deleted (from every bell; emails stay sent).
 *   The platform's own   for each kind: in the bell, by email, or both; how often;
 *                        when (the reminders, whose title and text can be the
 *                        admin's own); and to which plans. Saved per kind, audited.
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

const MAX_TITLE = 120;
const MAX_BODY = 1000;

/** Plan pills: all on means everyone (an empty list). */
function AudiencePills({
  audiences,
  value,
  onChange,
  disabled,
}: {
  audiences: string[];
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) {
  const everyone = value.length === 0;
  const toggle = (a: string) => {
    const current = everyone ? [...audiences] : value;
    const next = current.includes(a) ? current.filter((x) => x !== a) : [...current, a];
    onChange(next.length === audiences.length ? [] : next);
  };
  return (
    <div role="group" aria-label="Who gets it" className="flex flex-wrap items-center gap-2">
      <span className="mr-1 text-xs font-semibold text-muted-foreground">Who gets it</span>
      {audiences.map((a) => {
        const on = everyone || value.includes(a);
        return (
          <button
            key={a}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => toggle(a)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${
              on ? "border-primary/50 bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
          >
            {on && <Check className="h-3.5 w-3.5 text-primary" aria-hidden />}
            {AUDIENCE_LABEL[a] ?? a}
          </button>
        );
      })}
      {everyone && <span className="text-xs text-muted-foreground">That is everyone.</span>}
    </div>
  );
}

const audienceText = (a: string[]) => (a.length === 0 ? "Everyone" : a.map((x) => AUDIENCE_LABEL[x] ?? x).join(", "));

function Toggle({ on, onChange, label, icon }: { on: boolean; onChange: (v: boolean) => void; label: string; icon: React.ReactNode }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition ${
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
  const [open, setOpen] = useState(false);
  const changed = JSON.stringify(s) !== JSON.stringify(row.setting);

  const set = (patch: Partial<NotificationSetting>) => setS((prev) => ({ ...prev, ...patch }));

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
    <div className="space-y-4 px-4 py-4 sm:px-5" data-notification-type={row.type}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-semibold">
            {row.label} {s.inApp || s.email ? null : <Pill tone="warn">Off</Pill>}
          </p>
          <p className="mt-0.5 text-[13px] text-muted-foreground">{summary(row, s, audiences)}</p>
        </div>
        <Btn
          onClick={() => {
            if (open || changed) {
              setS(row.setting);
              setError(null);
              setOpen(false);
            } else setOpen(true);
          }}
          aria-expanded={open || changed}
        >
          {changed ? "Cancel" : open ? "Close" : "Change"}
        </Btn>
      </div>

      {(open || changed) && (
      <>
      <p className="text-[13px] text-muted-foreground">
        {row.description} {num(row.sentLastWeek)} went out in the last week.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Toggle on={s.inApp} onChange={(v) => set({ inApp: v })} label="In the app" icon={<Bell className="h-4 w-4" aria-hidden />} />
        <Toggle on={s.email} onChange={(v) => set({ email: v })} label="Email" icon={<Mail className="h-4 w-4" aria-hidden />} />

        {!row.scheduled && row.type !== "WELCOME" && (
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

      {row.scheduled && (
        <div className="space-y-3">
          <Choices
            label="How often"
            value={s.frequency ?? "DAILY"}
            onChange={(v) => set({ frequency: v as NotificationSetting["frequency"] })}
            options={[
              { value: "DAILY", label: "Every day" },
              { value: "WEEKLY", label: "Once a week" },
            ]}
          />
          {s.frequency === "WEEKLY" && (
            <Choices
              label="On"
              value={String(s.weekday)}
              onChange={(v) => set({ weekday: Number(v) })}
              options={WEEKDAYS.map((d, i) => ({ value: String(i + 1), label: d }))}
            />
          )}
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="font-semibold">At</span>
            <Select
              label="Hour"
              value={String(s.hour)}
              onChange={(v) => set({ hour: Number(v) })}
              options={Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: hourLabel(h) }))}
            />
            in each person's own time
          </div>
          {row.type === "PROFILE_REMINDER" && (
            <label className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              Stop after
              <input
                type="number"
                min={1}
                max={30}
                value={s.stopAfterDays ?? 7}
                onChange={(e) => set({ stopAfterDays: Math.max(1, Math.min(30, Number(e.target.value) || 1)) })}
                className={`${inputCls} !w-20`}
                aria-label="Days the reminder goes on for"
              />
              days. More than 7 can make people press "Report spam", and then our other emails suffer too.
            </label>
          )}
          {row.type === "DAILY_TIP" && (
            <label className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              Email every
              <input
                type="number"
                min={1}
                max={7}
                value={s.emailEveryDays ?? 2}
                onChange={(e) => set({ emailEveryDays: Math.max(1, Math.min(7, Number(e.target.value) || 1)) })}
                className={`${inputCls} !w-20`}
                aria-label="Days between two tip emails"
              />
              days. In the app it goes every day. No tip email on a day the profile reminder or a free trial email goes.
            </label>
          )}
        </div>
      )}

      <AudiencePills audiences={audiences} value={s.audience} onChange={(audience) => set({ audience })} />

      {row.wordingEditable && (
        <div className="grid gap-2 sm:grid-cols-2">
          {row.type === "PROFILE_REMINDER" && (
            <p className="text-xs text-muted-foreground sm:col-span-2">
              Ours says something else each day. Your own title or text goes out the same every day.
            </p>
          )}
          <label className="block text-[13px] font-medium text-foreground/85">
            Title (empty for ours)
            <input
              value={s.title ?? ""}
              maxLength={MAX_TITLE}
              onChange={(e) => set({ title: e.target.value || null })}
              className={`${inputCls} mt-1`}
              placeholder="Our own title"
            />
          </label>
          <label className="block text-[13px] font-medium text-foreground/85">
            Text (empty for ours)
            <textarea
              value={s.body ?? ""}
              maxLength={MAX_BODY}
              rows={2}
              onChange={(e) => set({ body: e.target.value || null })}
              className={`${inputCls} mt-1 resize-y`}
              placeholder="Our own text"
            />
          </label>
        </div>
      )}

      {error && <p className="text-[13px] text-red-700 dark:text-red-300">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Btn tone="primary" onClick={save} busy={busy} disabled={!changed}>
          Save
        </Btn>
        {(s.inApp || s.email) && (
          <Btn onClick={() => set({ inApp: false, email: false })} disabled={busy}>
            Turn off
          </Btn>
        )}
        {row.custom && (
          <Btn onClick={reset} disabled={busy}>
            <RotateCcw className="h-4 w-4" aria-hidden /> Back to the default
          </Btn>
        )}
        {row.setting.updatedBy && (
          <span className="self-center text-xs text-muted-foreground">Last changed by {row.setting.updatedBy}</span>
        )}
      </div>
      </>
      )}
    </div>
  );
}

/** "In the app and by email · to everyone · at most once a day", in one line. */
function summary(row: NotificationRow, s: NotificationSetting, audiences: string[]): string {
  if (!s.inApp && !s.email) return "Turned off: nobody gets it.";
  const how = s.inApp && s.email ? "In the app and by email" : s.inApp ? "In the app only" : "By email only";
  const who =
    s.audience.length === 0 || s.audience.length === audiences.length
      ? "to everyone"
      : `to ${s.audience.map((a) => AUDIENCE_LABEL[a] || a).join(", ")}`;
  if (row.type === "WELCOME") return `${how}, ${who}, once, straight after signing up.`;
  if (row.type === "DAILY_TIP") {
    const every = `every ${s.emailEveryDays ?? 2} days`;
    const how2 = s.inApp && s.email ? `In the app every day and by email ${every}` : s.inApp ? "In the app every day" : `By email ${every}`;
    return `${how2}, ${who}, from ${hourLabel(s.hour)} in each person's own time.`;
  }
  const until = row.type === "PROFILE_REMINDER" ? `, until the profile is complete (${s.stopAfterDays ?? 7} days at most)${s.frequency === "WEEKLY" ? "" : ", the first about 3 hours after signing up"}` : "";
  const when = row.scheduled
    ? `${s.frequency === "WEEKLY" ? `every ${WEEKDAYS[(s.weekday || 1) - 1]}` : "every day"} at ${hourLabel(s.hour)}${until}`
    : s.everyHours > 0
      ? s.everyHours % 24 === 0
        ? `at most once every ${s.everyHours === 24 ? "day" : `${s.everyHours / 24} days`}`
        : `at most once every ${s.everyHours} hours`
      : "every time it happens";
  return `${how}, ${who}, ${when}.`;
}

/**
 * The free trial's emails: each one, when it goes, how many went and how many
 * of those people then did what it was about. "Then", not "because of it".
 */
function TrialEmails({ on }: { on: boolean }) {
  const { data, error, loading, reload } = useLoad(() => adminApi.trialEmails(), []);
  const [open, setOpen] = useState<TrialEmailRow | null>(null);
  return (
    <Section
      title="Free trial emails"
      sub={
        on
          ? "On, after the profile is complete. Each goes once, one a day in the person's own morning, and never for something already done."
          : "Off. Read each one here first, then turn on Email for \"Free trial emails\" under Staying in touch."
      }
    >
      {loading ? (
        <Loading />
      ) : error ? (
        <div className="p-4">
          <ErrorBox message={error} onRetry={reload} />
        </div>
      ) : (
        <ul className="divide-y" data-trial-emails>
          {(data ?? []).map((r) => (
            <li key={r.step} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5">
              <div className="min-w-0 flex-1 basis-64">
                <p className="font-semibold">{r.subject}</p>
                <p className="mt-0.5 text-[13px] text-muted-foreground">{r.when}</p>
              </div>
              <p className="text-[13px] text-muted-foreground">
                {r.sent === 0
                  ? "None sent yet"
                  : `${num(r.sent)} sent, ${num(r.done)} then ${r.did} (${Math.round((100 * r.done) / r.sent)}%)`}
              </p>
              <Btn onClick={() => setOpen(r)}>Read it</Btn>
            </li>
          ))}
        </ul>
      )}
      {open && <TrialEmailPreview row={open} onClose={() => setOpen(null)} />}
    </Section>
  );
}

function TrialEmailPreview({ row, onClose }: { row: TrialEmailRow; onClose: () => void }) {
  const { data, error, loading, reload } = useLoad(() => adminApi.trialEmailPreview(row.step), [row.step]);
  return (
    <Dialog title={row.subject} onClose={onClose} wide>
      <p className="mb-3 text-[13px] text-muted-foreground">With a made-up person's name and numbers.</p>
      {loading ? (
        <Loading />
      ) : error || typeof data !== "string" ? (
        <ErrorBox message={error ?? "Couldn't load it."} onRetry={reload} />
      ) : (
        // No scripts, no links out of the frame: it is only looked at.
        <iframe title={row.subject} srcDoc={data} sandbox="" className="h-[60vh] w-full rounded-xl border bg-white" />
      )}
    </Dialog>
  );
}

/**
 * The daily tips: each one, how many people it went to, and how it reads. Who
 * gets which is worked out for each person: a feature of their plan they
 * haven't used comes first.
 */
function DailyTips({ on }: { on: boolean }) {
  const { data, error, loading, reload } = useLoad(() => adminApi.dailyTips(), []);
  const [open, setOpen] = useState<DailyTipRow | null>(null);
  return (
    <Section
      title="Daily tips"
      sub={
        on
          ? "On. One a day for each person, written for them: a feature of their plan they haven't used first, then something useful about what they use."
          : "Off. Read each one here first, then turn on \"Daily tips\" under Staying in touch."
      }
    >
      {loading ? (
        <Loading />
      ) : error ? (
        <div className="p-4">
          <ErrorBox message={error} onRetry={reload} />
        </div>
      ) : (
        <ul className="divide-y" data-daily-tips>
          {(data ?? []).map((r) => (
            <li key={r.tip} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5">
              <div className="min-w-0 flex-1 basis-64">
                <p className="font-semibold">{r.subject}</p>
                <p className="mt-0.5 text-[13px] text-muted-foreground">
                  {r.feature ? `${r.label}: for people who haven't used it yet` : r.label}
                </p>
              </div>
              <p className="text-[13px] text-muted-foreground">{r.shown === 0 ? "Not sent yet" : `Sent to ${num(r.shown)}`}</p>
              <Btn onClick={() => setOpen(r)}>Read it</Btn>
            </li>
          ))}
        </ul>
      )}
      {open && <DailyTipPreview row={open} onClose={() => setOpen(null)} />}
    </Section>
  );
}

function DailyTipPreview({ row, onClose }: { row: DailyTipRow; onClose: () => void }) {
  const { data, error, loading, reload } = useLoad(() => adminApi.dailyTipPreview(row.tip), [row.tip]);
  return (
    <Dialog title={row.subject} onClose={onClose} wide>
      <p className="mb-3 text-[13px] text-muted-foreground">As the email reads, for a made-up person. The app shows the same words.</p>
      {loading ? (
        <Loading />
      ) : error || typeof data !== "string" ? (
        <ErrorBox message={error ?? "Couldn't load it."} onRetry={reload} />
      ) : (
        <iframe title={row.subject} srcDoc={data} sandbox="" className="h-[60vh] w-full rounded-xl border bg-white" />
      )}
    </Dialog>
  );
}

const EMPTY_DRAFT: AnnouncementDraft = { title: "", body: "", link: "", action: "", inApp: true, email: false, audience: [], news: true };

const STATUS_PILL: Record<Announcement["status"], { tone: "muted" | "ok" | "warn" | "bad" | "info"; label: string }> = {
  DRAFT: { tone: "muted", label: "Draft" },
  SENDING: { tone: "info", label: "Sending" },
  SENT: { tone: "ok", label: "Sent" },
  FAILED: { tone: "bad", label: "Stopped" },
};

/** Write or change one. After it's sent only the words can change. */
function Editor({
  start,
  audiences,
  onClose,
  onSaved,
}: {
  start: Announcement | null;
  audiences: string[];
  onClose: () => void;
  onSaved: (a: Announcement, msg: string) => void;
}) {
  const sent = !!start && start.status !== "DRAFT";
  const [d, setD] = useState<AnnouncementDraft>(
    start
      ? {
          title: start.title,
          body: start.body ?? "",
          link: start.link ?? "",
          action: start.action ?? "",
          inApp: start.inApp,
          email: start.email,
          audience: start.audience,
          news: !!start.news,
        }
      : EMPTY_DRAFT,
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [reach, setReach] = useState<number | null>(null);
  const [newsOff, setNewsOff] = useState(0);
  const set = (patch: Partial<AnnouncementDraft>) => setD((p) => ({ ...p, ...patch }));
  const audienceKey = d.audience.join(",");

  useEffect(() => {
    if (sent) return;
    let live = true;
    setReach(null);
    adminApi
      .announcementRecipients(d.audience)
      .then((r) => {
        if (!live) return;
        setReach(r.people);
        setNewsOff(r.newsOff ?? 0);
      })
      .catch(() => live && setReach(null));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audienceKey, sent]);

  const save = async () => {
    setBusy(true);
    setErr(null);
    const body: AnnouncementDraft = {
      ...d,
      title: d.title.trim(),
      body: d.body?.trim() || null,
      link: d.link?.trim() || null,
      action: d.action?.trim() || null,
    };
    try {
      const saved = start ? await adminApi.updateAnnouncement(start.id, body) : await adminApi.createAnnouncement(body);
      onSaved(saved, start ? (sent ? "Saved. Every bell shows the new words." : "Draft saved.") : "Draft saved. Send it when it's ready.");
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title={start ? "Change the notification" : "New notification"} onClose={busy ? () => {} : onClose} wide>
      <div className="space-y-3">
        <label className="block text-[13px] font-medium text-foreground/85">
          Title
          <input
            value={d.title}
            maxLength={MAX_TITLE}
            onChange={(e) => set({ title: e.target.value })}
            className={`${inputCls} mt-1`}
            placeholder="New: search candidates by city"
            autoFocus
          />
        </label>
        <label className="block text-[13px] font-medium text-foreground/85">
          Text
          <textarea
            value={d.body ?? ""}
            maxLength={MAX_BODY}
            rows={4}
            onChange={(e) => set({ body: e.target.value })}
            className={`${inputCls} mt-1 resize-y`}
            placeholder="What changed, and what they can do with it."
          />
          <span className="mt-1 block text-right text-xs font-normal text-muted-foreground">{(d.body ?? "").length} / {MAX_BODY}</span>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-[13px] font-medium text-foreground/85">
            Opens (a page in the app, optional)
            <input
              value={d.link ?? ""}
              onChange={(e) => set({ link: e.target.value })}
              className={`${inputCls} mt-1`}
              placeholder="/plans"
            />
          </label>
          <label className="block text-[13px] font-medium text-foreground/85">
            Email button (optional)
            <input
              value={d.action ?? ""}
              maxLength={40}
              onChange={(e) => set({ action: e.target.value })}
              className={`${inputCls} mt-1`}
              placeholder="Open FiniteZen"
            />
          </label>
        </div>

        {sent ? (
          <p className="px-tile px-4 py-3 text-[13px] text-muted-foreground">
            Already sent to {audienceText(d.audience).toLowerCase()} ({d.inApp ? "bell" : ""}
            {d.inApp && d.email ? " and " : ""}
            {d.email ? "email" : ""}). New words show in every bell; emails already sent stay as they were.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Toggle on={d.inApp} onChange={(v) => set({ inApp: v })} label="In the app" icon={<Bell className="h-4 w-4" aria-hidden />} />
              <Toggle on={d.email} onChange={(v) => set({ email: v })} label="Email" icon={<Mail className="h-4 w-4" aria-hidden />} />
              {d.email && (
                <Toggle on={d.news} onChange={(v) => set({ news: v })} label="Product news" icon={<Megaphone className="h-4 w-4" aria-hidden />} />
              )}
            </div>
            {d.email && (
              <p className="text-xs text-muted-foreground">
                {d.news
                  ? "Product news: the email ends with a link to turn news emails off, and skips people who did. Their bell still gets it."
                  : "Not news (an account or service notice): the email goes to everyone picked, with no off link."}
              </p>
            )}
            <AudiencePills audiences={audiences} value={d.audience} onChange={(audience) => set({ audience })} />
            <p className="text-xs text-muted-foreground">
              {reach == null ? "Counting who it reaches…" : `Reaches ${num(reach)} ${reach === 1 ? "person" : "people"} now (verified accounts, not suspended).`}
              {reach != null && d.email && d.news && newsOff > 0
                ? ` ${num(newsOff)} of them turned news emails off and get the bell only.`
                : ""}
            </p>
          </>
        )}

        {err && <ErrorBox message={err} />}
        <div className="flex flex-wrap justify-end gap-2">
          <Btn onClick={onClose} disabled={busy}>
            Cancel
          </Btn>
          <Btn tone="primary" onClick={save} busy={busy} disabled={!d.title.trim() || (!sent && !d.inApp && !d.email)}>
            {start ? "Save" : "Save draft"}
          </Btn>
        </div>
      </div>
    </Dialog>
  );
}

function OwnNotifications({ audiences, onToast }: { audiences: string[]; onToast: (m: string) => void }) {
  const { data, error, loading, reload } = useLoad(() => adminApi.announcements(), []);
  const [editing, setEditing] = useState<Announcement | null | "new">(null);
  const [sending, setSending] = useState<Announcement | null>(null);
  const [deleting, setDeleting] = useState<Announcement | null>(null);
  const [reach, setReach] = useState<number | null>(null);
  const [newsOff, setNewsOff] = useState(0);
  const [show, setShow] = useState("all");

  // While one is sending, look again every few seconds.
  const anySending = (data ?? []).some((a) => a.status === "SENDING");
  useEffect(() => {
    if (!anySending) return;
    const t = setInterval(reload, 4000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anySending]);

  useEffect(() => {
    if (!sending) return;
    setReach(null);
    setNewsOff(0);
    adminApi
      .announcementRecipients(sending.audience)
      .then((r) => {
        setReach(r.people);
        setNewsOff(r.newsOff ?? 0);
      })
      .catch(() => setReach(null));
  }, [sending]);

  const all = data ?? [];
  const isDraft = (a: Announcement) => a.status === "DRAFT";
  const shown = all.filter((a) => show === "all" || isDraft(a) === (show === "draft"));

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Choices
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            { value: "all", label: "All", n: data ? all.length : undefined },
            { value: "sent", label: "Sent", n: data ? all.filter((a) => !isDraft(a)).length : undefined },
            { value: "draft", label: "Drafts", n: data ? all.filter(isDraft).length : undefined },
          ]}
        />
        <Btn tone="primary" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" aria-hidden /> Write a notification
        </Btn>
      </div>

      {error && <ErrorBox message={error} onRetry={reload} />}
      {!data ? (
        loading && <Loading />
      ) : shown.length === 0 ? (
        <div className="px-card">
          <Empty>
            {all.length === 0
              ? "Nothing written yet. Write one for everyone or for the plans you pick, in the app's bell, by email, or both."
              : show === "draft" ? "No drafts." : "Nothing sent yet."}
          </Empty>
        </div>
      ) : (
        <ul className="grid gap-4">
          {shown.map((a) => (
            <li key={a.id} className="px-card space-y-3 p-4 sm:p-5" data-announcement={a.id}>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="min-w-0 break-words text-base font-semibold">{a.title}</h2>
                  <Pill tone={STATUS_PILL[a.status].tone}>{STATUS_PILL[a.status].label}</Pill>
                </div>
                {a.body && <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed">{a.body}</p>}
              </div>
              <p className="text-[13px] text-muted-foreground">
                {audienceText(a.audience)}, {a.inApp && a.email ? "bell and email" : a.inApp ? "bell" : "email"}
                {a.link ? `, opens ${a.link}` : ""}.{" "}
                {a.email && a.news ? "Product news. " : ""}
                {a.status === "SENT" || a.status === "FAILED"
                  ? `${num(a.inAppCount)} in the bell and ${num(a.emailCount)} emails${a.emailOffCount ? ` (${num(a.emailOffCount)} had news emails off)` : ""}${a.sentAt ? `, ${fmtDate(a.sentAt)}` : ""}.`
                  : a.status === "SENDING"
                    ? `Sending, ${num(a.inAppCount)} so far.`
                    : `Written ${fmtDate(a.createdAt)}${a.createdBy ? ` by ${a.createdBy}` : ""}.`}
              </p>
              {a.error && <p className="text-[13px] text-red-700 dark:text-red-300">{a.error}</p>}
              {a.status !== "SENDING" && (
                <div className="flex flex-wrap gap-2">
                  {a.status === "DRAFT" && (
                    <Btn tone="primary" onClick={() => setSending(a)}>
                      <Send className="h-4 w-4" aria-hidden /> Send
                    </Btn>
                  )}
                  <Btn onClick={() => setEditing(a)}>
                    <Pencil className="h-4 w-4" aria-hidden /> {a.status === "DRAFT" ? "Edit" : "Change words"}
                  </Btn>
                  <Btn tone="danger" onClick={() => setDeleting(a)}>
                    <Trash2 className="h-4 w-4" aria-hidden /> Delete
                  </Btn>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <Editor
          start={editing === "new" ? null : editing}
          audiences={audiences}
          onClose={() => setEditing(null)}
          onSaved={(_, msg) => {
            onToast(msg);
            reload();
          }}
        />
      )}
      {sending && (
        <Confirm
          title="Send this notification?"
          body={
            <>
              <strong className="text-foreground">{sending.title}</strong> goes to{" "}
              {reach == null ? "…" : `${num(reach)} ${reach === 1 ? "person" : "people"}`} (
              {audienceText(sending.audience).toLowerCase()}){sending.inApp ? ", in their bell" : ""}
              {sending.email ? `${sending.inApp ? " and" : ""} by email` : ""}. It goes once.
              {sending.email && sending.news && newsOff > 0
                ? ` ${num(newsOff)} of them turned news emails off, so they get no email.`
                : ""}
              {sending.email ? " Emails can't be taken back after they're sent." : ""}
            </>
          }
          confirmLabel="Send now"
          onConfirm={async () => {
            await adminApi.sendAnnouncement(sending.id);
            onToast("Sending. The list shows how it goes.");
            reload();
          }}
          onClose={() => setSending(null)}
        />
      )}
      {deleting && (
        <Confirm
          title="Delete this notification?"
          danger
          body={
            deleting.status === "DRAFT"
              ? "The draft is deleted. Nobody has seen it."
              : `It leaves every bell it reached.${deleting.email ? " Emails already sent stay in people's inboxes." : ""}`
          }
          confirmLabel="Delete"
          onConfirm={async () => {
            await adminApi.deleteAnnouncement(deleting.id);
            onToast("Deleted.");
            reload();
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}

/** The ones that go out by themselves, one kind at a time. */
function Automatic({ types, audiences, onToast }: { types: NotificationRow[]; audiences: string[]; onToast: (m: string) => void }) {
  const groups = GROUPS.filter((g) => types.some((t) => t.group === g.key));
  const [group, setGroup] = useState<string>(groups[0]?.key ?? "");
  const rows = types.filter((t) => t.group === group);
  const welcome = rows.find((r) => r.type === "WELCOME");
  const reminder = rows.find((r) => r.type === "PROFILE_REMINDER");
  if (groups.length === 0) return <div className="px-card"><Empty>No automatic notifications.</Empty></div>;
  return (
    <>
      <Choices
        label="About"
        value={group}
        onChange={setGroup}
        options={groups.map((g) => ({ value: g.key, label: g.title, n: types.filter((t) => t.group === g.key).length }))}
      />
      <Section title={groups.find((g) => g.key === group)?.title} sub="Press Change on one to choose how it goes out and who gets it.">
        <div className="divide-y">
          {rows.map((r) => (
            <Row key={r.type} row={r} audiences={audiences} onSaved={onToast} />
          ))}
        </div>
      </Section>
      {welcome && reminder && (
        <WelcomeEmails
          welcomeOn={welcome.setting.email}
          reminderOn={reminder.setting.email}
          days={reminder.setting.stopAfterDays ?? 7}
          onToast={onToast}
        />
      )}
      {rows.some((r) => r.type === "TRIAL_JOURNEY") && (
        <TrialEmails on={rows.some((r) => r.type === "TRIAL_JOURNEY" && r.setting.email)} />
      )}
      {rows.some((r) => r.type === "DAILY_TIP") && (
        <DailyTips on={rows.some((r) => r.type === "DAILY_TIP" && (r.setting.inApp || r.setting.email))} />
      )}
    </>
  );
}

export function Notifications() {
  const { data, error, loading, reload } = useLoad(() => adminApi.notifications(), []);
  const toast = useToast();

  return (
    <>
      <Page
        page={PAGES.notifications}
        show={{
          own: <OwnNotifications audiences={data?.audiences ?? ["FREE", "STARTER", "GROWTH", "AGENCY", "TESTERS"]} onToast={toast.show} />,
          auto: error ? (
            <ErrorBox message={error} onRetry={reload} />
          ) : data ? (
            <Automatic types={data.types} audiences={data.audiences} onToast={toast.show} />
          ) : (
            loading && <Loading />
          ),
        }}
      />
      {toast.node}
    </>
  );
}
