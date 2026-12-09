import type { Tag } from "../lib/kitchen.ts";

// A small colour-filled pill with dark text on a soft background. Red is a pale rose, so it informs without shouting.
const TONES: Record<Tag["tone"], string> = {
  red: "bg-rose-100 text-rose-900 dark:bg-rose-900/40 dark:text-rose-100",
  orange: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100",
  green: "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100",
  grey: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
};

export function TagPill({ tone, children, small = false }: { tone: Tag["tone"]; children: React.ReactNode; small?: boolean }) {
  return (
    <span className={`inline-block w-fit rounded-full font-semibold ${small ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs"} ${TONES[tone]}`}>
      {children}
    </span>
  );
}
