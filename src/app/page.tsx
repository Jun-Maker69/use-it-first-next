"use client";
// Home: 3 savings cards, "Do I have…?" bar, and the Eat first list in 3 groups (BUILD_PLAN Phase 6).
import Link from "next/link";
import { useEffect, useState } from "react";
import { ItemRow } from "../components/ItemRow.tsx";
import { ItemSheet } from "../components/ItemSheet.tsx";
import { SavingsCards } from "../components/SavingsCards.tsx";
import { Sheet, btnPrimary, btnSoft, card } from "../components/Sheet.tsx";
import { singaporeToday } from "../lib/expiry.ts";
import { groupItems, makeLeftover, markThrown, markUsed, savingsStats, undoResolve } from "../lib/kitchen.ts";
import { shelfLifeData } from "../lib/shelf-life.ts";
import { setItems, useKitchen } from "../lib/storage.ts";
import type { Item } from "../lib/types.ts";

export default function Home() {
  const { items, ready } = useKitchen();
  const [openId, setOpenId] = useState<string | null>(null);
  const [showTotals, setShowTotals] = useState(false);
  const [undo, setUndo] = useState<{ id: string; text: string } | null>(null);
  const [leftoverFor, setLeftoverFor] = useState<Item | null>(null);
  const [dish, setDish] = useState("");
  const [laterOpen, setLaterOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);

  // Undo stays for 5 seconds (but not while the leftovers question is open).
  useEffect(() => {
    if (!undo || leftoverFor) return;
    const t = setTimeout(() => setUndo(null), 5000);
    return () => clearTimeout(t);
  }, [undo, leftoverFor]);

  if (!ready) return <div className="p-6 text-center text-sm text-zinc-500">Loading…</div>;

  const today = singaporeToday();
  const groups = groupItems(items, today);
  const stats = savingsStats(items, today);
  const total = groups.today.length + groups.week.length + groups.later.length;
  const openItem = items.find((i) => i.id === openId) ?? null;

  const replace = (next: Item) => setItems((all) => all.map((i) => (i.id === next.id ? next : i)));
  const remove = (id: string) => setItems((all) => all.filter((i) => i.id !== id));

  function finish(item: Item, kind: "used" | "thrown") {
    replace(kind === "used" ? markUsed(item, today) : markThrown(item, today));
    setUndo({ id: item.id, text: `${item.name} marked ${kind === "used" ? "used" : "thrown away"}` });
    if (kind === "used") { setDish(""); setLeftoverFor(item); }
  }

  async function ask() {
    const q = question.trim();
    if (!q || asking) return;
    setAsking(true);
    setAnswer(null);
    try {
      const body = {
        mode: "shop", question: q.slice(0, 300), diet: [],
        items: items.filter((i) => i.status === "in_kitchen").slice(0, 200)
          .map((i) => ({ name: i.name, storage: i.storage, expires: i.expires, status: i.status })),
      };
      const res = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      setAnswer(res.ok ? data.answer : data.error ?? "Couldn't answer, try again.");
    } catch {
      setAnswer("No internet. Try again when you're back online.");
    } finally {
      setAsking(false);
    }
  }

  const row = (item: Item) => (
    <ItemRow key={item.id} item={item} today={today}
      onUsed={() => finish(item, "used")} onThrown={() => finish(item, "thrown")}
      onOpen={() => setOpenId(item.id)} onGone={() => remove(item.id)} />
  );

  return (
    <main className="flex flex-col gap-3">
      <h1 className="text-xl font-bold">Use It First</h1>
      <SavingsCards stats={stats} onOpen={() => setShowTotals(true)} />

      <form onSubmit={(e) => { e.preventDefault(); ask(); }} className="flex gap-2">
        <input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={300} placeholder="🔍 Do I have…?"
          aria-label="Ask about your food"
          className="min-w-0 flex-1 rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900" />
        <button className={`${btnSoft} !rounded-full`} disabled={asking}>{asking ? "…" : "Ask"}</button>
      </form>
      {answer && (
        <div className={`${card} text-sm`}>
          <div className="whitespace-pre-wrap">{answer}</div>
          <div className="mt-2 flex items-center justify-between text-xs text-zinc-500">
            <span>Only checks food you added.</span>
            <button onClick={() => setAnswer(null)} className="font-semibold">Close</button>
          </div>
        </div>
      )}

      {total === 0 ? (
        <div className={`${card} flex flex-col items-center gap-3 py-8 text-center`}>
          <div className="text-5xl">🥬</div>
          <p className="font-semibold">Snap your groceries, or add one item by name.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/snap" className={btnPrimary}>📷 Take photo</Link>
            <Link href="/add" className={btnSoft}>✏️ Add by name</Link>
          </div>
          <Link href="/me" className="text-xs text-zinc-500 underline">Or load the demo kitchen (Me tab)</Link>
        </div>
      ) : (
        <>
          {groups.today.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="px-1 text-xs font-bold tracking-wide text-zinc-500">USE TODAY ({groups.today.length})</h2>
              {groups.today.map(row)}
            </section>
          )}
          {groups.week.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="px-1 text-xs font-bold tracking-wide text-zinc-500">THIS WEEK ({groups.week.length})</h2>
              {groups.week.map(row)}
            </section>
          )}
          {groups.later.length > 0 && (
            <section className="flex flex-col gap-2">
              <button onClick={() => setLaterOpen(!laterOpen)} className="px-1 text-left text-xs font-bold tracking-wide text-zinc-500">
                LATER ({groups.later.length}) {laterOpen ? "▾" : "▸"}
              </button>
              {laterOpen && groups.later.map(row)}
            </section>
          )}
        </>
      )}

      {undo && !leftoverFor && (
        <div className="fixed inset-x-0 bottom-24 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-zinc-900 px-4 py-3 text-sm text-white shadow-lg dark:bg-zinc-100 dark:text-zinc-900">
          <span className="truncate">{undo.text}</span>
          <button className="font-bold underline" onClick={() => {
            const it = items.find((i) => i.id === undo.id);
            if (it) replace(undoResolve(it));
            setUndo(null);
          }}>Undo</button>
        </div>
      )}

      {leftoverFor && (
        <Sheet title="Any leftovers?" onClose={() => setLeftoverFor(null)}>
          <p className="mb-3 text-sm text-zinc-500">Did you cook a dish with {leftoverFor.name}? Add what&apos;s left so you use it in time.</p>
          <input value={dish} onChange={(e) => setDish(e.target.value)} placeholder="Dish name, e.g. curry" maxLength={40}
            className="mb-3 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800" />
          <div className="flex gap-2">
            <button className={`${btnPrimary} flex-1`} disabled={!dish.trim()} onClick={() => {
              const l = makeLeftover(shelfLifeData, dish, today, crypto.randomUUID());
              setItems((all) => [...all, l]);
              setLeftoverFor(null);
            }}>Yes, add leftovers</button>
            <button className={`${btnSoft} flex-1`} onClick={() => setLeftoverFor(null)}>No</button>
          </div>
        </Sheet>
      )}

      {openItem && (
        <ItemSheet item={openItem} today={today} onClose={() => setOpenId(null)} onChange={replace}
          onGone={() => { remove(openItem.id); setOpenId(null); }} />
      )}

      {showTotals && (
        <Sheet title="All time" onClose={() => setShowTotals(false)}>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className={card}><div className="text-2xl font-bold">${stats.allTime.usd.toFixed(2)}</div><div className="text-xs text-zinc-500">saved</div></div>
            <div className={card}><div className="text-2xl font-bold">{stats.allTime.kg.toFixed(1)} kg</div><div className="text-xs text-zinc-500">rescued</div></div>
            <div className={card}><div className="text-2xl font-bold">{stats.allTime.used}</div><div className="text-xs text-zinc-500">used up</div></div>
            <div className={card}><div className="text-2xl font-bold">{stats.allTime.thrown}</div><div className="text-xs text-zinc-500">thrown away</div></div>
          </div>
          <p className="mt-3 text-center text-xs text-zinc-500">Estimated, from food you added.</p>
        </Sheet>
      )}
    </main>
  );
}
