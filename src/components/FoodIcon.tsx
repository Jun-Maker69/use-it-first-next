import { iconFor } from "../lib/kitchen.ts";
import type { Item } from "../lib/types.ts";

// Every food picture sits in the same fixed square box, whether it is an emoji or a letter tile,
// so names line up the same way in every row.
const BOX = {
  sm: "h-6 w-6 rounded-md text-sm",
  md: "h-10 w-10 rounded-xl text-2xl",
  lg: "h-12 w-12 rounded-2xl text-3xl",
} as const;
const TILE_TEXT = { sm: "text-xs", md: "text-lg", lg: "text-xl" } as const;
const TILE_COLOURS = [
  "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200",
  "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200",
  "bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200",
  "bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200",
  "bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200",
  "bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-200",
];

export function FoodIcon({ item, size = "md" }: { item: Pick<Item, "name" | "category">; size?: keyof typeof BOX }) {
  const icon = iconFor(item);
  const base = `inline-flex shrink-0 items-center justify-center leading-none ${BOX[size]}`;
  if (icon.kind === "tile") {
    return <span aria-hidden className={`${base} ${TILE_TEXT[size]} font-bold ${TILE_COLOURS[icon.hue]}`}>{icon.letter}</span>;
  }
  return <span aria-hidden className={base}>{icon.glyph}</span>;
}
