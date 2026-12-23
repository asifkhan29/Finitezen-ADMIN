import { useEffect, useState } from "react";
import { ChevronDown, Info } from "lucide-react";

/*
 * Pieces that make the admin readable for someone who doesn't build websites:
 *
 * - Explain: a long explanation folded behind "How this works".
 * - Tech and useTechDetails: ids and codes (Stripe and Razorpay ids, plan keys,
 *   IP addresses, payment ids) stay hidden until "Technical details" is on in
 *   the menu, because most people never need them.
 *
 * What each page and each of its parts is for: pages.ts.
 */

// ── a long explanation, folded ──────────────────────────────────────────

export function Explain({ title = "How this works", children }: { title?: string; children: React.ReactNode }) {
  return (
    <details className="px-tile group px-4 py-3 text-[13px] text-muted-foreground">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 font-semibold text-foreground/85 [&::-webkit-details-marker]:hidden">
        <Info className="h-3.5 w-3.5 text-primary" aria-hidden />
        {title}
        <ChevronDown className="ml-auto h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="mt-2 space-y-1.5 leading-relaxed">{children}</div>
    </details>
  );
}

// ── technical details ───────────────────────────────────────────────────

const TECH_KEY = "fz_admin_tech";

function applyTech(on: boolean) {
  document.documentElement.classList.toggle("show-tech", on);
}

/** "Technical details": off by default, remembered on this browser. */
export function useTechDetails() {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(TECH_KEY) === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    applyTech(on);
    try {
      localStorage.setItem(TECH_KEY, on ? "1" : "0");
    } catch {
      /* private mode: kept for this visit only */
    }
  }, [on]);
  return { on, toggle: () => setOn((v) => !v) };
}

/** Shown only with "Technical details" on (see styles.css: .tech). */
export function Tech({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <span className={`tech ${className}`}>{children}</span>;
}
