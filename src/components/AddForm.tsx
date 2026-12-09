"use client";
// "Add by name": type a food, pick what kind it is, and the app fills in storage, date, price and weight.
import { useState } from "react";
import { createItem } from "../lib/kitchen.ts";
import { CATEGORIES } from "../lib/schemas.ts";
import { shelfLifeData } from "../lib/shelf-life.ts";
import type { Category, Item } from "../lib/types.ts";
import { btnPrimary } from "./Sheet.tsx";

const LABEL: Record<Category, string> = {
  vegetable: "🥬 Vegetable", fruit: "🍎 Fruit", meat: "🍗 Meat", seafood: "🐟 Seafood", dairy: "🥛 Dairy", egg: "🥚 Egg",
  grain: "🍚 Rice, noodles, grain", bread: "🍞 Bread", sauce: "🫙 Sauce", snack: "🍪 Snack", drink: "🧃 Drink",
  cooked: "🍲 Cooked food", other: "🍽️ Other (tofu, tempeh…)",
};
const field = "w-full rounded-xl border border-zinc-300 bg-white px-3 py-3 text-sm dark:border-zinc-700 dark:bg-zinc-800";

export function AddForm({ today, onAdd, submitLabel = "Add" }: { today: string; onAdd: (item: Item) => void; submitLabel?: string }) {
  const [name, setName] = useState("");
  const [qty, setQty] = useState("");
  const [category, setCategory] = useState<Category>("vegetable");

  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => {
      e.preventDefault();
      if (!name.trim()) return;
      onAdd(createItem(shelfLifeData, { id: crypto.randomUUID(), name, qty: qty || "1", category, bought: today }));
      setName(""); setQty("");
    }}>
      <input className={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Food name, e.g. kailan" aria-label="Food name" />
      <input className={field} value={qty} onChange={(e) => setQty(e.target.value)} maxLength={30} placeholder="Amount (optional), e.g. 1 bunch" aria-label="Amount" />
      <select className={field} value={category} onChange={(e) => setCategory(e.target.value as Category)} aria-label="Kind of food">
        {CATEGORIES.map((c) => <option key={c} value={c}>{LABEL[c]}</option>)}
      </select>
      <button className={btnPrimary} disabled={!name.trim()}>{submitLabel}</button>
    </form>
  );
}
