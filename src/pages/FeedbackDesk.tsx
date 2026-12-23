import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Mail, X } from "lucide-react";
import { Pill, Section } from "@/components/admin/primitives";
import { Btn, Empty, ErrorBox, fmtDate, Loading, PlanPill, Toolbar, useLoad } from "@/components/admin/kit";
import { adminFeedbackApi, AdminFeedbackDto, FeedbackKind } from "@/components/admin/api/adminFeedbackService";
import { Choices } from "@/components/admin/strip";

/**
 * Support requests and feedback are saved in the same place on the server
 * ("feedbacks", told apart by where they were sent from), but they are different
 * jobs for the admin:
 *   - SUPPORT: someone is stuck or reporting a problem. Answer them by email,
 *     then mark it resolved.
 *   - FEEDBACK: stars and words from the Feedback page or the sign-out panel.
 * Each is its own part of Messages; both use this screen.
 */
const SOURCE_WORDS: Record<string, string> = { SIDEBAR: "From the Feedback page", LOGOUT: "When signing out", SUPPORT: "Support request" };

const COPY: Record<FeedbackKind, { loading: string; noneWaiting: string; none: string; loadError: string }> = {
  support: {
    loading: "Loading help requests…",
    noneWaiting: "Nobody is waiting. Every help request is answered.",
    none: "No help requests here.",
    loadError: "Help requests couldn't be loaded.",
  },
  feedback: {
    loading: "Loading feedback…",
    noneWaiting: "Nothing new. All feedback is marked as read.",
    none: "No feedback here.",
    loadError: "Feedback couldn't be loaded.",
  },
};

const isDone = (f: AdminFeedbackDto) => f.status === "Resolved";

export function Desk({ kind, onWaiting }: { kind: FeedbackKind; onWaiting?: (n: number) => void }) {
  const copy = COPY[kind];
  const support = kind === "support";
  const [open, setOpen] = useState<string | null>(null);
  const [show, setShow] = useState("waiting");
  const [problem, setProblem] = useState<string | null>(null);
  const { data, error, loading, reload, setData } = useLoad(() => adminFeedbackApi.getFeedbacks(kind), [kind]);

  const all = data || [];
  const waiting = all.filter((f) => !isDone(f));
  const done = all.filter(isDone);
  const shown = show === "all" ? all : show === "done" ? done : waiting;
  const rated = all.filter((f) => f.rating);
  const average = rated.length ? rated.reduce((a, f) => a + (f.rating || 0), 0) / rated.length : null;

  useEffect(() => {
    if (data) onWaiting?.(data.filter((f) => !isDone(f)).length);
  }, [data, onWaiting]);

  const setStatus = (id: string, status: string) => setData((prev) => (prev || []).map((f) => (f.id === id ? { ...f, status } : f)));
  const resolve = async (id: string) => {
    // It moves at once; if the server says no, it comes back.
    setProblem(null);
    setStatus(id, "Resolved");
    try {
      await adminFeedbackApi.resolve(id);
    } catch (err: any) {
      setStatus(id, "Pending");
      setProblem(err?.message || "That couldn't be marked resolved.");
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
            { value: "waiting", label: support ? "Waiting for an answer" : "New", n: waiting.length },
            { value: "done", label: support ? "Resolved" : "Read", n: done.length },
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
        <Section title={support ? "Help requests" : "Feedback"}><Empty>{show === "waiting" ? copy.noneWaiting : copy.none}</Empty></Section>
      ) : (
        <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {shown.map((f) => (
            <li key={f.id} className="px-card flex flex-col p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 break-all font-semibold">{f.email}</span>
                <PlanPill planKey={f.role || "FREE"} />
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {!support && f.rating ? <Stars n={f.rating} label={`${f.rating} of 5 stars`} /> : null}
                <span>{f.ts ? fmtDate(f.ts) : "No date"}</span>
                {!support && f.source && <span>{SOURCE_WORDS[f.source] || f.source}</span>}
              </div>
              <p className="mt-3 flex-grow whitespace-pre-wrap break-words text-[15px] leading-relaxed">
                {f.message || <span className="text-muted-foreground">{support ? "No message, screenshots only." : "No message, only stars."}</span>}
              </p>

              {f.images && f.images.length > 0 && (
                <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
                  {f.images.map((img, i) => (
                    <button key={i} type="button" onClick={() => setOpen(img)} aria-label={`Open screenshot ${i + 1}`} className="px-tile h-24 w-24 shrink-0 overflow-hidden transition hover:opacity-80">
                      <img src={img} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
                {support && f.email && !isDone(f) && (
                  <a href={`mailto:${f.email}?subject=${encodeURIComponent("Re: your FiniteZen support request")}`} className="px-btn px-btn--main">
                    <Mail className="h-4 w-4" aria-hidden /> Reply by email
                  </a>
                )}
                {isDone(f) ? (
                  <Pill tone="ok"><Check className="h-3 w-3" aria-hidden /> {support ? "Resolved" : "Read"}</Pill>
                ) : (
                  <Btn onClick={() => resolve(f.id)}><Check className="h-4 w-4" aria-hidden /> {support ? "Mark resolved" : "Mark as read"}</Btn>
                )}
                {support && f.email && isDone(f) && (
                  <a href={`mailto:${f.email}?subject=${encodeURIComponent("Re: your FiniteZen support request")}`} className="text-sm font-medium text-primary hover:underline">
                    Write again
                  </a>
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
