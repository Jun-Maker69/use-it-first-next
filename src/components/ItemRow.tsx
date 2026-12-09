"use client";
import { emojiFor, isStale, itemTag, type Tag } from "../lib/kitchen.ts";
import type { Item } from "../lib/types.ts";
import { card } from "./Sheet.tsx";

const BAR: Record<Tag["tone"], string> = { red: "bg-red-500", orange: "bg-amber-500", green: "bg-emerald-500", grey: "bg-zinc-400" };
const TEXT: Record<Tag["tone"], string> = {
  red: "text-red-600 dark:text-red-400", orange: "text-amber-600 dark:text-amber-400",
  green: "text-emerald-600 dark:text-emerald-400", grey: "text-zinc-500",
};

export function ItemRow(props: {
  item: Item; today: string;
  onUsed: () => void; onThrown: () => void; onOpen: () => void; onGone: () => void;
}) {
  const { item, today } = props;
  const tag = itemTag(item, today);
  const stale = isStale(item, today);
  return (
    <div className={`${card} flex items-center gap-2 !p-2`}>
      <div className={`h-12 w-1 shrink-0 rounded-full ${BAR[tag.tone]}`} />
      <button onClick={props.onOpen} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-label={`${item.name}, open details`}>
        <span className="text-2xl">{emojiFor(item)}</span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{item.name}</span>
          <span className="block truncate text-xs text-zinc-500">{item.qty}</span>
          <span className={`block text-xs font-semibold ${TEXT[tag.tone]}`}>{tag.label}</span>
        </span>
      </button>
      {stale ? (
        <div className="flex shrink-0 gap-1">
          <button onClick={props.onOpen} className="rounded-lg bg-zinc-100 px-2 py-2 text-xs font-semibold dark:bg-zinc-800">Yes, new date</button>
          <button onClick={props.onGone} className="rounded-lg bg-zinc-100 px-2 py-2 text-xs font-semibold dark:bg-zinc-800">Gone</button>
        </div>
      ) : (
        <div className="flex shrink-0 gap-1">
          {/* Outlined buttons with plain action words: they read as things to tap, not as a status. */}
          <button onClick={props.onUsed} aria-label={`I finished the ${item.name}`}
            className="rounded-lg border border-emerald-600 px-2.5 py-2 text-xs font-bold text-emerald-700 active:bg-emerald-600 active:text-white dark:text-emerald-400">Finished</button>
          <button onClick={props.onThrown} aria-label={`Toss out the ${item.name}`}
            className="rounded-lg border border-zinc-300 px-2.5 py-2 text-xs font-semibold text-zinc-600 active:bg-zinc-200 dark:border-zinc-600 dark:text-zinc-300 dark:active:bg-zinc-700">🗑 Toss</button>
        </div>
      )}
    </div>
  );
}
