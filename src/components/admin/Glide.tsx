import { useLayoutEffect, useRef, useState, useTransition } from "react";
import type { CSSProperties, ReactNode, RefObject } from "react";

/**
 * THE SELECTED ONE GLIDES. The platform's own piece (application-wise/src/
 * components/premium/Glide.tsx); strip.tsx uses it. One change: the chosen one
 * is brought back in sight when a number arriving beside another pushes it out.
 *
 * Tabs, filters and menus used to repaint the old choice and the new one in
 * place, so a click felt like a hard cut. Put a <Glide on={choice} /> FIRST
 * inside the group (which needs `relative isolate`): it draws the highlight
 * behind the chosen button, and when the choice changes it slides over there.
 *
 *   <div role="tablist" className="relative isolate ...">
 *     <Glide on={tab} />
 *     {tabs.map(... aria-selected / aria-pressed / aria-checked / data-on ...)}
 *   </div>
 *
 * The browser moves it by itself (transform only), so it stays smooth even
 * while React is still drawing what the choice opens. The buttons keep their
 * text colours and leave the background to it (styles.css, px-glide). `line`
 * draws the underline of underlined tabs instead of a pill.
 *
 * A row too long for the phone scrolls sideways: it keeps the chosen one in
 * sight, and fades out at the side where there is more, instead of cutting a
 * word in half at the edge (styles.css, data-more).
 *
 * <QuickPick> (below) makes the click itself quick: the buttons light up on their
 * own first and the page follows. useSwap is the last part: what the choice
 * shows fades in, instead of being there from one frame to the next.
 */
const CHOSEN = '[aria-selected="true"],[aria-pressed="true"],[aria-checked="true"],[data-on]';

export const prefersStill = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type Box = { x: number; y: number; w: number; h: number };

/** Where `el` is inside `host`, in the host's own units (scrolling and zooming don't change it). */
function boxIn(el: HTMLElement, host: HTMLElement): Box {
  let x = 0;
  let y = 0;
  let n: HTMLElement | null = el;
  while (n && n !== host) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

/** The row that scrolls sideways: the group itself, or the box right around it. */
function rowOf(host: HTMLElement): HTMLElement | null {
  for (const el of [host, host.parentElement]) {
    if (el && /auto|scroll/.test(getComputedStyle(el).overflowX)) return el;
  }
  return null;
}

/** Marks the sides of the row where there is more to see. */
function markMore(row: HTMLElement) {
  const left = row.scrollLeft > 4;
  const right = row.scrollLeft + row.clientWidth < row.scrollWidth - 4;
  const more = [left && "left", right && "right"].filter(Boolean).join(" ");
  if (more) row.dataset.more = more;
  else delete row.dataset.more;
}

/** Brings the chosen one into the middle of its row, when part of it is out of sight. Only the row moves, never the page. */
function bringIn(row: HTMLElement, el: HTMLElement, smooth: boolean) {
  if (row.scrollWidth <= row.clientWidth + 4 || typeof row.scrollTo !== "function") return;
  const r = row.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  if (b.left >= r.left + 24 && b.right <= r.right - 24) return;
  row.scrollTo({
    left: row.scrollLeft + (b.left + b.width / 2) - (r.left + r.width / 2),
    behavior: smooth && !prefersStill() ? "smooth" : "auto",
  });
}

export function Glide({
  on,
  className = "",
  line = false,
  pick = CHOSEN,
}: {
  /** What is chosen now; when it changes, the highlight moves. */
  on: string | number | boolean | null | undefined;
  /** Only when the highlight should look different from the usual soft violet. */
  className?: string;
  /** An underline instead of a pill. */
  line?: boolean;
  /** Finds the chosen one, when it isn't marked with aria-selected / pressed / checked or data-on. */
  pick?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const at = useRef<Box | null>(null);
  const move = useRef<Animation | null>(null);

  useLayoutEffect(() => {
    const pill = ref.current;
    const host = pill?.parentElement;
    if (!pill || !host) return;

    const place = (glide: boolean) => {
      const el = host.querySelector<HTMLElement>(pick);
      const box = el && boxIn(el, host);
      const from = at.current;
      if (!box || !box.w) {
        at.current = null;
        pill.style.opacity = "0";
        return;
      }
      if (from && from.x === box.x && from.y === box.y && from.w === box.w && from.h === box.h) return;
      // Mid-way to another one? Then it goes on from exactly there.
      let start = from;
      if (glide && from && move.current?.playState === "running") {
        const m = new DOMMatrixReadOnly(getComputedStyle(pill).transform);
        start = { x: from.x + m.m41, y: from.y + m.m42, w: from.w * m.m11, h: from.h * m.m22 };
      }
      move.current?.cancel();
      move.current = null;
      at.current = box;
      Object.assign(pill.style, {
        opacity: "1",
        // The corners of what it sits behind.
        borderRadius: line ? "" : getComputedStyle(el).borderRadius,
        left: `${box.x}px`,
        // A pixel up: the row that scrolls sideways cuts off its last one.
        top: line ? `${box.y + box.h - 3}px` : `${box.y}px`,
        width: `${box.w}px`,
        height: line ? "2px" : `${box.h}px`,
      } satisfies Partial<CSSProperties>);
      if (!glide || !start || typeof pill.animate !== "function" || prefersStill()) return;
      const drop = line ? start.y + start.h - (box.y + box.h) : start.y - box.y;
      const tall = line ? 1 : start.h / box.h;
      move.current = pill.animate(
        [
          { transform: `translate(${start.x - box.x}px,${drop}px) scale(${start.w / box.w},${tall})` },
          { transform: "translate(0px,0px) scale(1,1)" },
        ],
        { duration: 280, easing: "cubic-bezier(.3,.85,.25,1)" },
      );
    };

    const row = rowOf(host);
    const first = at.current == null;
    const show = (smooth: boolean) => {
      const el = row && host.querySelector<HTMLElement>(pick);
      if (row && el) bringIn(row, el, smooth);
      if (row) markMore(row);
    };
    const moved = () => row && markMore(row);

    place(true);
    show(!first);
    row?.addEventListener("scroll", moved, { passive: true });
    if (typeof ResizeObserver === "undefined") return () => row?.removeEventListener("scroll", moved);
    // Numbers arriving, a font loading, the window changing: follow, without a slide.
    const seen = new ResizeObserver(() => {
      place(false);
      show(false);
    });
    seen.observe(host);
    for (const child of host.children) if (child !== pill) seen.observe(child);
    return () => {
      seen.disconnect();
      row?.removeEventListener("scroll", moved);
    };
  }, [on, line, pick]);

  return <span ref={ref} aria-hidden data-line={line || undefined} className={`px-glide ${className}`} />;
}

/**
 * THE BUTTONS ANSWER FIRST.
 *
 * Changing a tab used to redraw the whole page before the tab itself could
 * light up. Inside a <QuickPick> only the buttons are drawn again at the click;
 * the page changes in a transition, in small pieces that never hold up the
 * highlight, typing or the next click.
 *
 *   <QuickPick value={tab} onPick={setTab}>
 *     {(tab, setTab) => <>...the buttons, with these two in place of the page's...</>}
 *   </QuickPick>
 *
 * For one choice out of several. Not for tick-all-that-apply chips: a second
 * quick click there would start from a list without the first.
 */
export function QuickPick<T>({
  value,
  onPick,
  children,
}: {
  value: T;
  /** NoInfer: what is chosen now says the type, not the setter. */
  onPick: (next: NoInfer<T>) => void;
  children: (value: T, pick: (next: T) => void) => ReactNode;
}) {
  const [pending, start] = useTransition();
  const [next, setNext] = useState<{ value: T } | null>(null);
  const pick = (to: T) => {
    setNext({ value: to });
    start(() => onPick(to));
  };
  return <>{children(pending && next ? next.value : value, pick)}</>;
}

/**
 * What a choice opens comes in softly: put the ref on the box that holds it.
 * Only a quick fade and a few pixels of movement, run by the browser, on the
 * box that is already there - nothing is thrown away and drawn again.
 * `rise={0}` for a box with something fixed or sticky inside.
 */
export function useSwap<T extends HTMLElement>(on: unknown, rise = 6): RefObject<T | null> {
  const ref = useRef<T>(null);
  const last = useRef(on);
  useLayoutEffect(() => {
    if (last.current === on) return;
    last.current = on;
    const el = ref.current;
    if (!el || typeof el.animate !== "function" || prefersStill()) return;
    el.animate(
      rise
        ? [{ opacity: 0.2, transform: `translateY(${rise}px)` }, { opacity: 1, transform: "none" }]
        : [{ opacity: 0.2 }, { opacity: 1 }],
      { duration: 220, easing: "cubic-bezier(.2,.7,.3,1)" },
    );
  }, [on, rise]);
  return ref;
}
