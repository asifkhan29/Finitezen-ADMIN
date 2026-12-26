import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Check, Images, Loader2, Mail, Phone, X } from "lucide-react";
import { Pill, Section } from "@/components/admin/primitives";
import { Btn, Empty, ErrorBox, fmtDate, Loading, PlanPill, Toolbar, useLoad } from "@/components/admin/kit";
import { adminFeedbackApi, AdminFeedbackDto, FeedbackKind, FeedbackStatus } from "@/components/admin/api/adminFeedbackService";
import { Choices } from "@/components/admin/strip";

/**
 * Support requests and feedback are saved in the same place on the server
 * ("feedbacks", told apart by where they were sent from), but they are different
 * jobs for the admin:
 *   - SUPPORT: someone is stuck or reporting a problem. It moves Pending ->
 *     Working -> Done, like a card in a CRM; write to them or call them.
 *   - FEEDBACK: stars and words from the Feedback page or the sign-out panel;
 *     new or read.
 * Each is its own part of Messages; both use this screen.
 *
 * Screenshots are read only when they are opened: with them in it, the list was
 * too big to load.
 */
const SOURCE_WORDS: Record<string, string> = { SIDEBAR: "From the Feedback page", LOGOUT: "When signing out", SUPPORT: "Support request" };

const COPY: Record<FeedbackKind, { loading: string; empty: Record<string, string>; loadError: string }> = {
  support: {
    loading: "Loading help requests…",
    empty: {
      Pending: "Nobody is waiting. Every help request has been picked up.",
      Working: "Nothing is being worked on right now.",
      Resolved: "Nothing is done yet.",
      all: "No help requests yet.",
    },
    loadError: "Help requests couldn't be loaded.",
  },
  feedback: {
    loading: "Loading feedback…",
    empty: { Pending: "Nothing new. All feedback is marked as read.", Resolved: "Nothing is marked as read yet.", all: "No feedback yet." },
    loadError: "Feedback couldn't be loaded.",
  },
};

export const STATUS_WORDS: Record<FeedbackStatus, string> = { Pending: "Pending", Working: "Working", Resolved: "Done" };
const TONES: Record<FeedbackStatus, "warn" | "info" | "ok"> = { Pending: "warn", Working: "info", Resolved: "ok" };

/** Anything the server doesn't name is still waiting. */
const statusOf = (f: AdminFeedbackDto): FeedbackStatus => (f.status === "Resolved" || f.status === "Working" ? f.status : "Pending");

export function Desk({ kind, onWaiting }: { kind: FeedbackKind; onWaiting?: (n: number) => void }) {
  const copy = COPY[kind];
  const support = kind === "support";
  const [open, setOpen] = useState<string | null>(null);
  const [show, setShow] = useState("Pending");
  const [problem, setProblem] = useState<string | null>(null);
  const { data, error, loading, reload, setData } = useLoad(() => adminFeedbackApi.getFeedbacks(kind), [kind]);

  const all = data || [];
  const count = (s: FeedbackStatus) => all.filter((f) => statusOf(f) === s).length;
  const shown = show === "all" ? all : all.filter((f) => statusOf(f) === show);
  const rated = all.filter((f) => f.rating);
  const average = rated.length ? rated.reduce((a, f) => a + (f.rating || 0), 0) / rated.length : null;

  useEffect(() => {
    if (data) onWaiting?.(data.filter((f) => statusOf(f) === "Pending").length);
  }, [data, onWaiting]);

  const patch = (id: string, change: Partial<AdminFeedbackDto>) =>
    setData((prev) => (prev || []).map((f) => (f.id === id ? { ...f, ...change } : f)));
  const move = async (f: AdminFeedbackDto, to: FeedbackStatus) => {
    if (statusOf(f) === to) return;
    // It moves at once; if the server says no, it comes back.
    setProblem(null);
    patch(f.id, { status: to, statusAt: new Date().toISOString(), statusBy: null });
    try {
      await adminFeedbackApi.setStatus(f.id, to);
    } catch (err: any) {
      patch(f.id, { status: f.status, statusAt: f.statusAt, statusBy: f.statusBy });
      setProblem(err?.message || "That couldn't be saved. Please try again.");
    }
  };

  if (loading && !data) return <Loading label={copy.loading} />;
  if (error && !data) return <ErrorBox message={error || copy.loadError} onRetry={reload} />;

  return (
    <>
      <Toolbar>
        <Choices
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            { value: "Pending", label: support ? "Pending" : "New", n: count("Pending") },
            ...(support ? [{ value: "Working", label: "Working", n: count("Working") }] : []),
            { value: "Resolved", label: support ? "Done" : "Read", n: count("Resolved") },
            { value: "all", label: "All", n: all.length },
          ]}
        />
      </Toolbar>
      {problem && <ErrorBox message={problem} />}
      {!support && average != null && (
        <div className="px-card flex flex-wrap items-center gap-x-4 gap-y-1 p-4 sm:p-5">
          <span className="text-3xl font-semibold tracking-[-0.03em]">{average.toFixed(1)}</span>
          <Stars n={Math.round(average)} label={`${average.toFixed(1)} of 5 stars`} />
          <span className="text-sm text-muted-foreground">the average of {rated.length} {rated.length === 1 ? "rating" : "ratings"} here</span>
        </div>
      )}

      {shown.length === 0 ? (
        <Section title={support ? "Help requests" : "Feedback"}><Empty>{copy.empty[show] ?? copy.empty.all}</Empty></Section>
      ) : (
        <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {shown.map((f) => (
            <li key={f.id} data-request={f.id} className="px-card flex flex-col p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {f.userId ? (
                  <Link to={`/users/${f.userId}`} className="min-w-0 break-all font-semibold hover:text-primary hover:underline">{f.email}</Link>
                ) : (
                  <span className="min-w-0 break-all font-semibold">{f.email}</span>
                )}
                <span className="flex items-center gap-2">
                  {support && <Pill tone={TONES[statusOf(f)]}>{STATUS_WORDS[statusOf(f)]}</Pill>}
                  <PlanPill planKey={f.role || "FREE"} />
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {!support && f.rating ? <Stars n={f.rating} label={`${f.rating} of 5 stars`} /> : null}
                <span>{f.ts ? fmtDate(f.ts) : "No date"}</span>
                {!support && f.source && <span>{SOURCE_WORDS[f.source] || f.source}</span>}
                {support && f.statusAt && statusOf(f) !== "Pending" && (
                  <span>{STATUS_WORDS[statusOf(f)]} since {fmtDate(f.statusAt)}{f.statusBy ? `, by ${f.statusBy}` : ""}</span>
                )}
              </div>
              <p className="mt-3 flex-grow whitespace-pre-wrap break-words text-[15px] leading-relaxed">
                {f.message || <span className="text-muted-foreground">{support ? "No message, screenshots only." : "No message, only stars."}</span>}
              </p>

              <Screenshots f={f} onOpen={setOpen} />

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
                {support ? (
                  <>
                    <Choices
                      label="Status"
                      value={statusOf(f)}
                      onChange={(v) => void move(f, v as FeedbackStatus)}
                      options={(Object.keys(STATUS_WORDS) as FeedbackStatus[]).map((s) => ({ value: s, label: STATUS_WORDS[s] }))}
                    />
                    <span className="flex flex-wrap items-center gap-2 sm:ml-auto">
                      {f.phone && (
                        <a href={`tel:${f.phone}`} className="px-btn" aria-label={`Call ${f.phone}`}>
                          <Phone className="h-4 w-4" aria-hidden /> {f.phone}
                        </a>
                      )}
                      {f.email && (
                        <a href={`mailto:${f.email}?subject=${encodeURIComponent("Re: your FiniteZen support request")}`} className="px-btn px-btn--main">
                          <Mail className="h-4 w-4" aria-hidden /> Reply by email
                        </a>
                      )}
                    </span>
                  </>
                ) : statusOf(f) === "Resolved" ? (
                  <Pill tone="ok"><Check className="h-3 w-3" aria-hidden /> Read</Pill>
                ) : (
                  <Btn onClick={() => void move(f, "Resolved")}><Check className="h-4 w-4" aria-hidden /> Mark as read</Btn>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {open && <Screenshot src={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/** "3 screenshots": pressed, they are read and shown. A server not updated yet sends them with the list. */
function Screenshots({ f, onOpen }: { f: AdminFeedbackDto; onOpen: (src: string) => void }) {
  const [images, setImages] = useState<string[] | null>(f.images && f.images.length > 0 ? f.images : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = f.imageCount ?? 0;
  if (!images && n === 0) return null;

  const load = async () => {
    setBusy(true);
    setError(null);
    try {
      setImages(await adminFeedbackApi.getImages(f.id));
    } catch (err: any) {
      setError(err?.message || "The screenshots couldn't be loaded.");
    } finally {
      setBusy(false);
    }
  };

  if (!images) {
    return (
      <div className="mt-4">
        <Btn onClick={() => void load()} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Images className="h-4 w-4" aria-hidden />}
          {busy ? "Opening…" : `Show ${n} ${n === 1 ? "screenshot" : "screenshots"}`}
        </Btn>
        {error && <p className="mt-2 text-sm text-rose-700 dark:text-rose-300" role="alert">{error}</p>}
      </div>
    );
  }
  if (images.length === 0) return <p className="mt-4 text-sm text-muted-foreground">The screenshots can't be shown.</p>;
  return (
    <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
      {images.map((img, i) => (
        <button key={i} type="button" onClick={() => onOpen(img)} aria-label={`Open screenshot ${i + 1}`} className="px-tile h-24 w-24 shrink-0 overflow-hidden transition hover:opacity-80">
          <img src={img} alt="" className="h-full w-full object-cover" />
        </button>
      ))}
    </div>
  );
}

function Stars({ n, label }: { n: number; label: string }) {
  return (
    <span className="text-base leading-none text-amber-500" role="img" aria-label={label}>
      {"★".repeat(n)}
      <span className="text-muted-foreground/30">{"★".repeat(Math.max(0, 5 - n))}</span>
    </span>
  );
}

/** A screenshot, as big as the window. Esc or a press anywhere closes it. */
function Screenshot({ src, onClose }: { src: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return createPortal(
    <div onClick={onClose} role="dialog" aria-modal="true" aria-label="Screenshot" className="fixed inset-0 z-[60] grid place-items-center bg-[#0b0618]/85 p-5 backdrop-blur-sm">
      <img src={src} alt="Screenshot they sent" className="max-h-[88vh] max-w-full rounded-2xl shadow-2xl" />
      <button type="button" autoFocus aria-label="Close" className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25">
        <X className="h-5 w-5" aria-hidden />
      </button>
    </div>,
    document.body,
  );
}
