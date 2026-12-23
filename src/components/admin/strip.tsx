import { useId } from "react";
import type { LucideIcon } from "lucide-react";
import { Glide, QuickPick } from "./Glide";

/*
 * THE STRIP: a row of choices that is always in sight, in place of dropdowns.
 *
 *   <PartStrip>  a page's own parts ("Everyone", "Plans", "Sign-ins"): one is
 *                open at a time. Big, violet, stays on top while you scroll.
 *   <Choices>    a choice inside a part ("Waiting / Resolved / All", "7 / 30 /
 *                90 days"). Small, with its question in front of it.
 *
 * A number beside a choice says how many it holds, so you know before you
 * press. Arrow keys move along a strip. Too long for the phone, it scrolls
 * sideways and fades out where there is more (Glide.tsx).
 */

export type StripItem = {
  value: string;
  label: React.ReactNode;
  icon?: LucideIcon;
  /** How many it holds, or a short note. Left out when undefined. */
  n?: number | string | null;
  /** Something in here needs a look: its number is shown red, with a dot. */
  alert?: boolean;
  disabled?: boolean;
  /** A small dot: typed here, not saved yet. */
  dirty?: boolean;
};

function Row({
  kind,
  label,
  value,
  onChange,
  items,
  className = "",
  idBase,
  wrap,
  ask,
}: {
  kind: "tabs" | "choice";
  label: string;
  value: string;
  onChange: (v: string) => void;
  items: StripItem[];
  className?: string;
  idBase: string;
  wrap?: boolean;
  ask?: boolean;
}) {
  const tabs = kind === "tabs";
  return (
    <QuickPick value={value} onPick={onChange}>
      {(quick, quickPick) => {
        // `ask`: the highlight waits for the answer in the dialog.
        const now = ask ? value : quick;
        const pick = ask ? onChange : quickPick;
        const at = Math.max(0, items.findIndex((i) => i.value === now));
        const move = (e: React.KeyboardEvent) => {
          const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
          const last = items.length - 1;
          // With `ask` the arrow keys only move along; Enter or Space chooses.
          const from = ask ? Math.max(0, items.findIndex((i) => `${idBase}-${i.value}` === document.activeElement?.id)) : at;
          let to = step ? from + step : e.key === "Home" ? 0 : e.key === "End" ? last : null;
          if (to === null) return;
          e.preventDefault();
          for (let i = 0; i < items.length; i++, to += step || (e.key === "End" ? -1 : 1)) {
            const next = items[((to % items.length) + items.length) % items.length];
            if (next.disabled) continue;
            if (!ask) pick(next.value);
            document.getElementById(`${idBase}-${next.value}`)?.focus();
            return;
          }
        };
        return (
          <div
            role={tabs ? "tablist" : "radiogroup"}
            aria-label={label}
            onKeyDown={move}
            className={`px-strip ${wrap ? "px-strip--wrap" : ""} ${className}`}
          >
            <Glide on={now} />
            {items.map((i, n) => {
              const on = i.value === now;
              const Icon = i.icon;
              return (
                <button
                  key={i.value}
                  id={`${idBase}-${i.value}`}
                  type="button"
                  role={tabs ? "tab" : "radio"}
                  aria-selected={tabs ? on : undefined}
                  aria-checked={tabs ? undefined : on}
                  tabIndex={n === at ? 0 : -1}
                  disabled={i.disabled}
                  data-choice={i.value}
                  onClick={() => i.value !== now && pick(i.value)}
                  className="px-strip__item"
                >
                  {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden />}
                  {i.label}
                  {i.n !== undefined && i.n !== null && i.n !== "" && (
                    <span className={`px-strip__n ${i.alert ? "!bg-rose-600 !text-white" : ""}`}>
                      {typeof i.n === "number" ? i.n.toLocaleString() : i.n}
                    </span>
                  )}
                  {i.alert && (i.n === undefined || i.n === null || i.n === "") && (
                    <span className="h-2 w-2 rounded-full bg-rose-500" role="img" aria-label="needs a look" />
                  )}
                  {i.dirty && <span className="h-2 w-2 rounded-full bg-amber-500" role="img" aria-label="not saved yet" />}
                </button>
              );
            })}
          </div>
        );
      }}
    </QuickPick>
  );
}

/** A page's parts. Stays under the top edge while the page scrolls. */
export function PartStrip({
  label,
  value,
  onChange,
  items,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  items: StripItem[];
}) {
  return (
    <div className="sticky top-16 z-20 md:top-3" data-parts>
      <Row kind="tabs" idBase="part" label={label} value={value} onChange={onChange} items={items} className="px-strip--page px-dock" />
    </div>
  );
}

/** One choice out of a few, all in sight. Takes what the old dropdown took: value, onChange, options, label. */
export function Choices({
  label,
  value,
  onChange,
  options,
  hideLabel,
  wrap,
  ask,
}: {
  /** The question it answers: "Show", "Plan", "Period". */
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: StripItem[];
  /** The label is only read out, not shown. */
  hideLabel?: boolean;
  /** Goes on to a second line instead of scrolling sideways (in dialogs and forms). */
  wrap?: boolean;
  /** Pressing one opens a dialog first: the highlight moves only once the value really changes. */
  ask?: boolean;
}) {
  const id = useId();
  return (
    <div className={`flex min-w-0 max-w-full flex-col gap-1.5 ${wrap ? "" : "sm:flex-row sm:items-center sm:gap-3"}`} data-choices={label}>
      {!hideLabel && (
        <span aria-hidden className="shrink-0 text-xs font-semibold text-muted-foreground">
          {label}
        </span>
      )}
      <div className="min-w-0 max-w-full">
        <Row kind="choice" idBase={id} label={label} value={value} onChange={onChange} items={options} wrap={wrap} ask={ask} />
      </div>
    </div>
  );
}
