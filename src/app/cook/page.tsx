"use client";
// Cook: tick the food to use, pick a style, get recipes (BUILD_PLAN Phase 6, 5.3).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Skeleton } from "../../components/Skeleton.tsx";
import { btnPrimary, btnSoft, card } from "../../components/Sheet.tsx";
import { singaporeToday } from "../../lib/expiry.ts";
import { COOK_REQUEST_KEY, type CookRequest } from "../../lib/cook-request.ts";
import { groupItems, itemTag, preTicked } from "../../lib/kitchen.ts";
import { FoodIcon } from "../../components/FoodIcon.tsx";
import { TagPill } from "../../components/TagPill.tsx";
import { STYLES } from "../../lib/schemas.ts";
import { useKitchen } from "../../lib/storage.ts";

export default function Cook() {
  const router = useRouter();
  const { items, diet, ready } = useKitchen();
  const [picked, setPicked] = useState<Set<string> | null>(null); // null = use the 3 soonest
  const [style, setStyle] = useState<(typeof STYLES)[number]>("Local");
  if (!ready) return <Skeleton rows={5} />;

  const today = singaporeToday();
  const g = groupItems(items, today);
  const list = [...g.today, ...g.week, ...g.later].filter((i) => i.condition !== "spoiled");
  const ticked = picked ?? new Set(preTicked(items, today));
  const chosen = list.filter((i) => ticked.has(i.id));

  const toggle = (id: string) => {
    const next = new Set(ticked);
    if (next.has(id)) next.delete(id); else next.add(id);
    setPicked(next);
  };

  function getRecipes() {
    if (chosen.length === 0) return;
    const req: CookRequest = { id: crypto.randomUUID(), ids: chosen.map((i) => i.id), style };
    window.sessionStorage.setItem(COOK_REQUEST_KEY, JSON.stringify(req));
    router.push("/cook/recipes");
  }

  if (list.length === 0) {
    return (
      <main className="flex flex-col gap-3 md:mx-auto md:w-full md:max-w-xl">
        <h1 className="text-xl font-bold">What shall we cook?</h1>
        <div className={`${card} flex flex-col items-center gap-3 py-8 text-center`}>
          <div className="text-5xl">🍳</div>
          <p className="font-semibold">Add food first.</p>
          <p className="text-xs text-zinc-500">Then tick what you want to use up and get a recipe.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/snap" className={btnPrimary}>📷 Take photo</Link>
            <Link href="/add" className={btnSoft}>✏️ Add by name</Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex flex-col gap-3 md:mx-auto md:w-full md:max-w-xl">
      <h1 className="text-xl font-bold">What shall we cook?</h1>
      <p className="text-xs text-zinc-500">Tick the food to use. The 3 soonest are ticked for you.</p>

      <div className="flex flex-col gap-2">
        {list.map((i) => {
          const on = ticked.has(i.id);
          const tag = itemTag(i, today);
          return (
            <button key={i.id} onClick={() => toggle(i.id)} aria-pressed={on}
              className={`${card} flex items-center gap-3 !p-2 text-left ${on ? "!border-emerald-600" : ""}`}>
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-sm font-bold ${on ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-300 dark:border-zinc-600"}`}>{on ? "✓" : ""}</span>
              <FoodIcon item={i} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{i.name}</span>
              <TagPill tone={tag.tone} small>{tag.label}</TagPill>
            </button>
          );
        })}
      </div>

      <div>
        <div className="mb-1 text-xs font-semibold text-zinc-500">Style</div>
        <div className="flex flex-wrap gap-2">
          {STYLES.map((s) => (
            <button key={s} onClick={() => setStyle(s)} aria-pressed={style === s}
              className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${style === s ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-300 dark:border-zinc-700"}`}>{s}</button>
          ))}
        </div>
      </div>

      <p className="text-xs text-zinc-500">
        Diet: {diet.length ? diet.join(", ") : "none"} · <Link href="/me" className="font-semibold underline">Change</Link>
      </p>

      <button className={btnPrimary} onClick={getRecipes} disabled={chosen.length === 0}>
        {chosen.length === 0 ? "Tick some food first" : "Get recipes"}
      </button>
    </main>
  );
}
