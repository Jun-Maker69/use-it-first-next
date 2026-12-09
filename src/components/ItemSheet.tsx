"use client";
// Tap a food on Home: edit amount or date, move it, mark it opened, or remove it (BUILD_PLAN 4.4, Phase 6).
import { markOpened, moveStorage, openedDays } from "../lib/expiry.ts";
import { itemTag, labelTypeText, sourceLabel } from "../lib/kitchen.ts";
import { FoodIcon } from "./FoodIcon.tsx";
import { TagPill } from "./TagPill.tsx";
import { shelfLifeData } from "../lib/shelf-life.ts";
import type { Item, Storage } from "../lib/types.ts";
import type { ReactNode } from "react";
import { Sheet, btnSoft } from "./Sheet.tsx";

const STORAGES: Array<{ id: Storage; label: string }> = [
  { id: "fridge", label: "Fridge" }, { id: "freezer", label: "Freezer" }, { id: "pantry", label: "Pantry" },
];
const input = "w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800";

export function ItemSheet(props: {
  item: Item; today: string; onClose: () => void; onChange: (next: Item) => void; onGone: () => void;
  /** Review screen: the name can be fixed too, "Opened" is hidden, and the remove button says "Delete". */
  draft?: boolean;
  extra?: ReactNode;
}) {
  const { item, today } = props;
  const tag = itemTag(item, today);
  const canOpen = !props.draft && !item.opened && openedDays(shelfLifeData, item.name, item.category) != null;
  const kind = labelTypeText(item);

  return (
    <Sheet title={item.name} icon={<FoodIcon item={item} size="lg" />} onClose={props.onClose}>
      <div className="flex flex-col gap-4">
        <div className="text-sm">
          <TagPill tone={tag.tone}>{tag.label}</TagPill>{tag.hint ? <span> {tag.hint}</span> : null}
          <div className="text-xs text-zinc-500">
            {sourceLabel(item)}{kind ? ` · ${kind}` : ""}{item.printedText ? ` · printed "${item.printedText}"` : ""}
            {item.opened ? ` · Opened ${item.opened}` : ""}
          </div>
        </div>

        {props.draft && (
          <label className="text-xs font-semibold text-zinc-500">Name
            <input className={input} value={item.name} maxLength={60} onChange={(e) => props.onChange({ ...item, name: e.target.value })} />
          </label>
        )}

        <label className="text-xs font-semibold text-zinc-500">Amount
          <input className={input} value={item.qty} maxLength={30} onChange={(e) => props.onChange({ ...item, qty: e.target.value })} />
        </label>

        <label className="text-xs font-semibold text-zinc-500">Good until
          <input className={input} type="date" value={item.expires ?? ""}
            onChange={(e) => e.target.value && props.onChange({ ...item, expires: e.target.value, expirySource: "user", needsCheck: undefined })} />
        </label>

        <div className="flex gap-2">
          <label className="flex-1 text-xs font-semibold text-zinc-500">Price (S$)
            <input className={input} type="number" inputMode="decimal" min="0" max="9999" step="0.1" value={item.estPriceSgd ?? ""}
              onChange={(e) => props.onChange({ ...item, estPriceSgd: e.target.value === "" ? undefined : Math.min(9999, Math.max(0, Number(e.target.value))) })} />
          </label>
          <label className="flex-1 text-xs font-semibold text-zinc-500">Weight (g)
            <input className={input} type="number" inputMode="numeric" min="0" max="99999" step="10" value={item.estWeightG ?? ""}
              onChange={(e) => props.onChange({ ...item, estWeightG: e.target.value === "" ? undefined : Math.min(99999, Math.max(0, Math.round(Number(e.target.value)))) })} />
          </label>
        </div>

        <div>
          <div className="mb-1 text-xs font-semibold text-zinc-500">Kept in</div>
          <div className="flex gap-2">
            {STORAGES.map((s) => (
              <button key={s.id} onClick={() => props.onChange(moveStorage(shelfLifeData, item, s.id, today))}
                className={`${btnSoft} flex-1 !px-2 ${item.storage === s.id ? "!bg-emerald-600 !text-white" : ""}`}>
                {s.id === "fridge" && item.storage === "freezer" ? "Move to fridge" : s.label}
              </button>
            ))}
          </div>
        </div>

        {props.extra}
        {canOpen && (
          <button className={btnSoft} onClick={() => props.onChange(markOpened(shelfLifeData, item, today))}>📦 I opened it today</button>
        )}
        <button className={`${btnSoft} !text-red-600`} onClick={props.onGone}>{props.draft ? "Delete this food" : "Remove from my list (not counted)"}</button>
      </div>
    </Sheet>
  );
}
