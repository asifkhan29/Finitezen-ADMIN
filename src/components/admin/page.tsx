import { useEffect, useState } from "react";
import { ChevronDown, ChevronLeft, Lightbulb, type LucideIcon } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { PartStrip } from "./strip";
import type { AdminPage, Part } from "./pages";

/*
 * THE SHAPE OF EVERY PAGE: a banner saying where you are and what it is for,
 * the strip of parts, and under it the one part that is open.
 *
 *   <Page page={PAGES.people} show={{ everyone: <Users />, ... }} />
 *
 * Only the open part is on the page, so only its numbers are asked for. The
 * open part is kept in the address (?tab=), so a refresh or a shared link
 * opens the same one.
 */

/** The open part, kept in the address as ?tab=. An unknown one opens the first. */
export function useTab(ids: string[]): [string, (id: string) => void] {
  const [params, setParams] = useSearchParams();
  const asked = params.get("tab");
  const current = asked && ids.includes(asked) ? asked : ids[0];
  const set = (id: string) => setParams(id === ids[0] ? {} : { tab: id }, { replace: true });
  return [current, set];
}

/** A number in the banner. */
export type HeroStat = { label: string; value: React.ReactNode; sub?: React.ReactNode };

type FrameProps = {
  icon?: LucideIcon;
  /** Instead of the icon: a person's initials. */
  avatar?: React.ReactNode;
  title: React.ReactNode;
  /** Under the name, above the sentence: pills, an email address. */
  meta?: React.ReactNode;
  back?: { to: string; label: string };
  /** On the right of the banner. */
  side?: React.ReactNode;
  stats?: HeroStat[];
  parts: Part[];
  /** Counts and warnings beside a part's name, by part id. */
  marks?: Record<string, { n?: number | string | null; alert?: boolean } | undefined>;
  tab: string;
  onTab: (id: string) => void;
  children: React.ReactNode;
};

export function PageFrame({ icon: Icon, avatar, title, meta, back, side, stats, parts, marks, tab, onTab, children }: FrameProps) {
  const part = parts.find((p) => p.id === tab) ?? parts[0];
  return (
    <div className="space-y-4 sm:space-y-5">
      <header className="px-hero">
        {back && (
          <Link to={back.to} className="px-hero__soft -mt-1 mb-2.5 inline-flex items-center gap-1 text-xs font-medium hover:underline">
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden /> {back.label}
          </Link>
        )}
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <div className="flex min-w-0 flex-1 basis-[17rem] items-start gap-3.5 sm:gap-4">
            {avatar ??
              (Icon && (
                <span className="px-hero__icon">
                  <Icon className="h-6 w-6" aria-hidden />
                </span>
              ))}
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-2xl font-semibold leading-tight tracking-[-0.03em] sm:text-[1.75rem]">{title}</h1>
              {meta && <div className="mt-1.5">{meta}</div>}
              <Purpose part={part} />
            </div>
          </div>
          {side && <div className="flex flex-wrap items-center gap-2">{side}</div>}
        </div>
        {stats && stats.length > 0 && (
          <dl className="mt-4 grid grid-cols-2 gap-2 sm:mt-5 sm:gap-3 lg:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="px-stat">
                <dt className="px-hero__soft text-xs">{s.label}</dt>
                <dd className="mt-0.5 break-words text-lg font-semibold leading-tight tracking-[-0.02em] xl:text-2xl">{s.value}</dd>
                {s.sub && <dd className="px-hero__soft mt-0.5 text-xs">{s.sub}</dd>}
              </div>
            ))}
          </dl>
        )}
      </header>

      {/* A page with one part has nothing to choose. */}
      {parts.length > 1 && (
        <PartStrip
          label="Parts of this page"
          value={part.id}
          onChange={onTab}
          items={parts.map((p) => ({ value: p.id, label: p.label, icon: p.icon, ...marks?.[p.id] }))}
        />
      )}

      <div key={part.id} role={parts.length > 1 ? "tabpanel" : undefined} aria-labelledby={parts.length > 1 ? `part-${part.id}` : undefined} className="px-in space-y-4" data-part={part.id}>
        {children}
      </div>
    </div>
  );
}

/** What the open part is for, in one line; its tips open on a click. */
function Purpose({ part }: { part: Part }) {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [part.id]);
  return (
    <div data-page-guide>
      <p className="px-hero__soft mt-1 min-h-[2.75em] text-sm leading-snug sm:min-h-0">
        {part.what}
        {part.tips && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="ml-1.5 inline-flex items-center gap-0.5 font-semibold text-[color:var(--px-hero-ink)] hover:underline"
          >
            {open ? "Hide tips" : "Tips"}
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
          </button>
        )}
      </p>
      {open && part.tips && (
        <ul className="px-hero__glass mt-3 space-y-1.5 rounded-2xl px-3.5 py-3 text-[13px] leading-snug">
          {part.tips.map((t) => (
            <li key={t} className="flex items-start gap-2">
              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A page from the list in pages.ts, with something to show for each of its parts. */
export function Page({
  page,
  show,
  ...rest
}: { page: AdminPage; show: Record<string, React.ReactNode> } & Pick<FrameProps, "marks" | "side" | "stats">) {
  const [tab, setTab] = useTab(page.parts.map((p) => p.id));
  return (
    <PageFrame icon={page.icon} title={page.title} parts={page.parts} tab={tab} onTab={setTab} {...rest}>
      {show[tab]}
    </PageFrame>
  );
}
