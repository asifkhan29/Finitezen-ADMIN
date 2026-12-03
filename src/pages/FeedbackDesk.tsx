import { useEffect, useMemo, useState } from "react";
import { Pill } from "@/components/admin/primitives";
import { Loader2, Mail } from "lucide-react";
import { ErrorBox, Select } from "@/components/admin/kit";
import { adminFeedbackApi, AdminFeedbackDto, FeedbackKind } from "@/components/admin/api/adminFeedbackService";

/**
 * Support requests and feedback are saved in the same place on the server
 * ("feedbacks", told apart by where they were sent from), but they are different
 * jobs for the admin:
 *   - SUPPORT: someone is stuck or reporting a problem. Answer them by email,
 *     then mark it resolved.
 *   - FEEDBACK: stars and words from the Feedback page or the sign-out panel.
 * Each has its own page; both use this screen.
 */
const SOURCE_WORDS: Record<string, string> = { SIDEBAR: "From the Feedback page", LOGOUT: "When signing out", SUPPORT: "Support request" };

const COPY: Record<FeedbackKind, { title: string; loading: string; noneWaiting: string; none: string; loadError: string }> = {
  support: {
    title: "Support requests",
    loading: "Loading support requests…",
    noneWaiting: "Nothing waiting. Every support request is answered.",
    none: "No support requests here.",
    loadError: "Support requests couldn't be loaded.",
  },
  feedback: {
    title: "Feedback",
    loading: "Loading feedback…",
    noneWaiting: "Nothing waiting. All feedback is resolved.",
    none: "No feedback here.",
    loadError: "Feedback couldn't be loaded.",
  },
};

const formatDate = (isoString: string | null) => {
  if (!isoString) return "Unknown";
  return new Date(isoString).toLocaleString("en-US", {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
};

export function SupportDesk() {
  return <Desk kind="support" />;
}

export function FeedbackDesk() {
  return <Desk kind="feedback" />;
}

function Desk({ kind }: { kind: FeedbackKind }) {
  const copy = COPY[kind];
  const [open, setOpen] = useState<string | null>(null);
  const [feedbacks, setFeedbacks] = useState<AdminFeedbackDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [show, setShow] = useState("Pending");
  const shown = useMemo(() => feedbacks.filter((f) => show === "All" || (show === "Pending" ? f.status !== "Resolved" : f.status === "Resolved")), [feedbacks, show]);
  const rated = feedbacks.filter((f) => f.rating);
  const average = rated.length ? rated.reduce((a, f) => a + (f.rating || 0), 0) / rated.length : null;

  useEffect(() => {
    let live = true;
    setIsLoading(true);
    setError(null);
    adminFeedbackApi
      .getFeedbacks(kind)
      .then((data) => live && setFeedbacks(data))
      .catch((err: any) => live && setError(err?.message || copy.loadError))
      .finally(() => live && setIsLoading(false));
    return () => {
      live = false;
    };
  }, [kind, copy.loadError]);

  const handleResolve = async (id: string) => {
    // Optimistic UI update
    setFeedbacks((prev) => prev.map((f) => (f.id === id ? { ...f, status: "Resolved" } : f)));
    try {
      await adminFeedbackApi.resolve(id);
    } catch (err: any) {
      setFeedbacks((prev) => prev.map((f) => (f.id === id ? { ...f, status: "Pending" } : f)));
      setError(err?.message || "That couldn't be marked resolved.");
    }
  };

  if (isLoading) {
    return (
      <div className="h-[60vh] flex flex-col items-center justify-center text-muted-foreground gap-3">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <span className="text-sm">{copy.loading}</span>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-in fade-in duration-700">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{copy.title}</h1>
          <p className="text-sm text-muted-foreground">
            {feedbacks.filter((f) => f.status !== "Resolved").length} waiting · {feedbacks.length} in all
            {kind === "feedback" && average != null && <> · average {average.toFixed(1)} ★ from {rated.length}</>}
          </p>
          {kind === "support" && (
            <p className="mt-1 text-xs text-muted-foreground">Sent from the Support page. Reply by email, then mark it resolved.</p>
          )}
        </div>
        <Select label="Show" value={show} onChange={setShow} options={[{ value: "Pending", label: "Waiting" }, { value: "Resolved", label: "Resolved" }, { value: "All", label: "All" }]} />
      </div>
      {error && <ErrorBox message={error} />}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {shown.map((f) => (
          <div key={f.id} className="rounded-xl border bg-card p-5 shadow-[var(--shadow-card)] flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <Pill tone={f.role?.includes("ELITE") ? "info" : f.role?.includes("PRO") ? "ok" : "muted"}>
                {f.role || "NORMAL HR"}
              </Pill>
              <Pill tone={f.status === "Resolved" ? "ok" : "warn"}>{f.status === "Resolved" ? "Resolved" : "Waiting"}</Pill>
            </div>

            <div className="break-all text-sm font-medium">{f.email}</div>
            {kind === "feedback" && (f.rating || f.source) && (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {f.rating ? <span className="text-amber-500" aria-label={`${f.rating} of 5 stars`}>{"★".repeat(f.rating)}<span className="text-muted-foreground/40">{"★".repeat(5 - f.rating)}</span></span> : null}
                {f.source && <span>{SOURCE_WORDS[f.source] || f.source}</span>}
              </div>
            )}
            <p className="mt-2 text-sm text-muted-foreground flex-grow whitespace-pre-wrap break-words">
              {f.message || (kind === "feedback" ? "No message, rating only." : "No message, screenshots only.")}
            </p>

            {f.images && f.images.length > 0 && (
              <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
                {f.images.map((imgBase64, idx) => (
                  <button
                    key={idx}
                    onClick={() => setOpen(imgBase64)}
                    className="flex-shrink-0 block w-24 h-24 overflow-hidden rounded-md border bg-muted/30 hover:opacity-80 transition"
                  >
                    <img src={imgBase64} alt={`Attachment ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            <div className="mt-4 pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span className="tabular-nums">{formatDate(f.ts)}</span>
              <span className="flex items-center gap-3">
                {kind === "support" && f.email && (
                  <a
                    href={`mailto:${f.email}?subject=${encodeURIComponent("Re: your FiniteZen support request")}`}
                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                  >
                    <Mail className="h-3 w-3" /> Reply by email
                  </a>
                )}
                {f.status !== "Resolved" && (
                  <button onClick={() => handleResolve(f.id)} className="font-medium text-primary hover:underline">
                    Mark resolved
                  </button>
                )}
              </span>
            </div>
          </div>
        ))}

        {shown.length === 0 && (
          <div className="col-span-1 md:col-span-2 py-12 text-center text-muted-foreground border rounded-xl border-dashed">
            {show === "Pending" ? copy.noneWaiting : copy.none}
          </div>
        )}
      </div>

      {/* Full Screen Image Modal */}
      {open && (
        <div onClick={() => setOpen(null)} className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm grid place-items-center p-6 animate-in fade-in duration-200">
          <img src={open} alt="attachment full" className="max-h-[90vh] max-w-[90vw] rounded-lg shadow-2xl" />
        </div>
      )}
    </div>
  );
}
