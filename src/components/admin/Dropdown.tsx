import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";

/**
 * THE ADMIN'S DROPDOWN, in place of the browser's own <select>: a list in the
 * admin's colours (light or dark, from the theme tokens) with the chosen item
 * ticked. Keyboard, screen readers and phones work as with <select>; the list
 * is drawn above the page, so a table or card never cuts it off.
 *
 * Built on Radix Select, with "" swapped for a private stand-in (Radix
 * doesn't allow an empty value), so callers use "" as they did before.
 */

export type DropdownOption = {
  value: string;
  label: React.ReactNode;
  /** Plain words for type-ahead and screen readers, when label isn't a string. */
  text?: string;
  disabled?: boolean;
  /** Options with the same group are listed under it, in the order the groups first appear. */
  group?: string;
};

type Props = {
  value: string | null | undefined;
  onChange: (value: string) => void;
  options: DropdownOption[];
  /** Shown when the value matches no option. */
  placeholder?: React.ReactNode;
  /** Classes for the field (not used with overlay). */
  className?: string;
  /** Classes for the open list, e.g. a wider minimum. */
  contentClassName?: string;
  id?: string;
  disabled?: boolean;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  /** An invisible trigger over a face the caller draws. */
  overlay?: boolean;
  /** Where the list opens against the field. */
  align?: "start" | "center" | "end";
  /** The value in a monospace font (ids, times). */
  mono?: boolean;
};

const EMPTY = "\u0000empty";
const toInner = (v: string) => (v === "" ? EMPTY : v);
const toOuter = (v: string) => (v === EMPTY ? "" : v);

const FIELD =
  "inline-flex min-h-10 min-w-0 items-center justify-between gap-2 rounded-xl border border-input bg-card px-3 py-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:ring-2 data-[state=open]:ring-ring";

export const Dropdown = React.forwardRef<HTMLButtonElement, Props>(function Dropdown(
  {
    value,
    onChange,
    options,
    placeholder,
    className,
    contentClassName,
    id,
    disabled,
    overlay,
    align = "start",
    mono,
    ...aria
  },
  ref,
) {
  const current = value ?? "";
  const known = options.some((o) => o.value === current);
  const inner = known ? toInner(current) : "";

  // Groups in the order they first appear; ungrouped options first.
  const sections = React.useMemo(() => {
    const out: { group: string | null; items: DropdownOption[] }[] = [];
    for (const o of options) {
      const g = o.group ?? null;
      let s = out.find((x) => x.group === g);
      if (!s) {
        s = { group: g, items: [] };
        if (g === null) out.unshift(s);
        else out.push(s);
      }
      s.items.push(o);
    }
    return out;
  }, [options]);

  const item = (o: DropdownOption) => (
    <SelectPrimitive.Item
      key={o.value}
      value={toInner(o.value)}
      disabled={o.disabled}
      textValue={o.text ?? (typeof o.label === "string" ? o.label : o.value)}
      className={`relative flex min-h-8 cursor-pointer select-none items-center rounded-md py-1.5 pl-8 pr-3 text-xs leading-snug text-popover-foreground outline-none transition-colors data-[disabled]:cursor-not-allowed data-[highlighted]:bg-accent data-[state=checked]:font-semibold data-[highlighted]:text-accent-foreground data-[disabled]:opacity-40 ${
        mono ? "font-mono" : ""
      }`}
    >
      <span className="absolute left-2.5 flex h-4 w-4 items-center justify-center">
        <SelectPrimitive.ItemIndicator>
          <Check className="h-3.5 w-3.5" aria-hidden />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );

  return (
    <SelectPrimitive.Root value={inner} onValueChange={(v) => onChange(toOuter(v))} disabled={disabled}>
      <SelectPrimitive.Trigger
        ref={ref}
        id={id}
        {...aria}
        className={
          overlay
            ? "absolute inset-0 h-full w-full cursor-pointer rounded-[inherit] opacity-0 outline-none disabled:cursor-not-allowed"
            : `${className ?? FIELD} ${mono ? "font-mono" : ""}`
        }
      >
        {overlay ? (
          <span className="sr-only">
            <SelectPrimitive.Value placeholder={placeholder} />
          </span>
        ) : (
          <>
            <span className="min-w-0 flex-1 truncate">
              <SelectPrimitive.Value placeholder={<span className="text-muted-foreground">{placeholder ?? "Choose…"}</span>} />
            </span>
            <SelectPrimitive.Icon asChild>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden />
            </SelectPrimitive.Icon>
          </>
        )}
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          side="bottom"
          align={align}
          sideOffset={6}
          collisionPadding={8}
          className={`relative z-[400] max-h-[min(22rem,var(--radix-select-content-available-height))] min-w-[max(var(--radix-select-trigger-width),10rem)] max-w-[min(28rem,calc(100vw-1rem))] overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-lg data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-1 data-[side=top]:slide-in-from-bottom-1 ${
            contentClassName ?? ""
          }`}
        >
          <SelectPrimitive.ScrollUpButton className="flex h-6 cursor-default items-center justify-center text-muted-foreground">
            <ChevronUp className="h-4 w-4" aria-hidden />
          </SelectPrimitive.ScrollUpButton>
          <SelectPrimitive.Viewport className="p-1">
            {sections.map((s, i) =>
              s.group === null ? (
                <React.Fragment key="__ungrouped">{s.items.map(item)}</React.Fragment>
              ) : (
                <SelectPrimitive.Group key={s.group}>
                  {i > 0 && <SelectPrimitive.Separator className="mx-2 my-1 h-px bg-border" />}
                  <SelectPrimitive.Label className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {s.group}
                  </SelectPrimitive.Label>
                  {s.items.map(item)}
                </SelectPrimitive.Group>
              ),
            )}
          </SelectPrimitive.Viewport>
          <SelectPrimitive.ScrollDownButton className="flex h-6 cursor-default items-center justify-center text-muted-foreground">
            <ChevronDown className="h-4 w-4" aria-hidden />
          </SelectPrimitive.ScrollDownButton>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
});
