"use client";
// Cook: tick the food to use, pick a style, get recipes (BUILD_PLAN Phase 6, 5.3).
import Link from "next/link";
import { useState } from "react";
import { btnPrimary, btnSoft, card } from "../../components/Sheet.tsx";
import { singaporeToday } from "../../lib/expiry.ts";
import { emojiFor, groupItems, itemTag, preTicked } from "../../lib/kitchen.ts";
import { STYLES } from "../../lib/schemas.ts";
import { useKitchen } from "../../lib/storage.ts";

export default function Cook() {
  const { items, diet, ready } = useKitchen();
  const [picked, setPicked] = useState<Set<string> | null>(null); // null = use the 3 soonest
  const [style, setStyle] = useState<(typeof STYLES)[number]>("Local");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  if (!ready) return null;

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

  async function getRecipes() {
    if (chosen.length === 0 || loading) return;
    setLoading(true);
    setResult(null);
    try {
      const body = {
        mode: "recipe", style, diet, question: "Dinner idea?",
        items: chosen.slice(0, 200).map((i) => ({ name: i.name, storage: i.storage, expires: i.expires, status: i.status })),
      };
      const res = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      setResult(res.ok ? { ok: true, text: String(data.answer).replace(/\*\*/g, "") } : { ok: false, text: data.error ?? "Couldn't get recipes, try again." });
    } catch {
      setResult({ ok: false, text: "No internet. Try again when you're back online." });
    } finally {
      setLoading(false);
    }
  }

  if (list.length === 0) {
    return (
      <main className="flex flex-col gap-3">
        <h1 className="text-xl font-bold">What shall we cook?</h1>
        <div className={`${card} flex flex-col items-center gap-3 py-8 text-center`}>
          <div className="text-5xl">🍳</div>
          <p className="font-semibold">Add food first.</p>
          <Link href="/snap" className={btnPrimary}>📷 Take photo</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="flex flex-col gap-3">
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
              <span className="text-xl">{emojiFor(i)}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{i.name}</span>
              <span className="text-xs text-zinc-500">{tag.label}</span>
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

      <button className={btnPrimary} onClick={getRecipes} disabled={chosen.length === 0 || loading}>
        {loading ? "Thinking of a dish…" : chosen.length === 0 ? "Tick some food first" : "Get recipes"}
      </button>

      {result && (
        <div className={`${card} ${result.ok ? "" : "!border-red-400"}`}>
          <div className="whitespace-pre-wrap text-sm">{result.text}</div>
          {result.ok && <button className={`${btnSoft} mt-3`} onClick={getRecipes}>Try another idea</button>}
        </div>
      )}
    </main>
  );
}
