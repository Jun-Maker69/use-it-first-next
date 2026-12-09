"use client";
// Home: 3 savings cards, a search box, and the Eat first list in 3 groups (BUILD_PLAN Phase 6).
import Link from "next/link";
import { useEffect, useState } from "react";
import { ItemRow } from "../components/ItemRow.tsx";
import { ItemSheet } from "../components/ItemSheet.tsx";
import { SavingsCards } from "../components/SavingsCards.tsx";
import { Skeleton } from "../components/Skeleton.tsx";
import { Sheet, btnPrimary, btnSoft, card } from "../components/Sheet.tsx";
import { singaporeToday } from "../lib/expiry.ts";
import { groupItems, markThrown, markUsed, savingsStats, searchItems, undoResolve } from "../lib/kitchen.ts";
import { setItems, useKitchen } from "../lib/storage.ts";
import type { Item } from "../lib/types.ts";

export default function Home() {
  const { items, ready } = useKitchen();
  const [openId, setOpenId] = useState<string | null>(null);
  const [showTotals, setShowTotals] = useState(false);
  const [undo, setUndo] = useState<{ id: string; text: string } | null>(null);
  const [laterOpen, setLaterOpen] = useState(false);
  const [query, setQuery] = useState("");

  // Undo stays for 5 seconds.
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 5000);
    return () => clearTimeout(t);
  }, [undo]);

  if (!ready) return <Skeleton cards rows={4} />;

  const today = singaporeToday();
  const groups = groupItems(items, today);
  const stats = savingsStats(items, today);
  const total = groups.today.length + groups.week.length + groups.later.length;
  const openItem = items.find((i) => i.id === openId) ?? null;
  const searching = query.trim().length > 0;
  const found = searching ? searchItems(items, query) : [];

  const replace = (next: Item) => setItems((all) => all.map((i) => (i.id === next.id ? next : i)));
  const remove = (id: string) => setItems((all) => all.filter((i) => i.id !== id));

  function finish(item: Item, kind: "used" | "thrown") {
    replace(kind === "used" ? markUsed(item, today) : markThrown(item, today));
    setUndo({ id: item.id, text: kind === "used" ? `You finished the ${item.name}` : `You tossed out the ${item.name}` });
  }

  const row = (item: Item) => (
    <ItemRow key={item.id} item={item} today={today}
      onUsed={() => finish(item, "used")} onThrown={() => finish(item, "thrown")}
      onOpen={() => setOpenId(item.id)} onGone={() => remove(item.id)} />
  );

  return (
    <main className="flex flex-col gap-3 md:grid md:grid-cols-[340px_1fr] md:items-start md:gap-6">
      <div className="flex flex-col gap-3 md:sticky md:top-24">
      <h1 className="text-xl font-bold md:hidden">Use It First</h1>
      <SavingsCards stats={stats} onOpen={() => setShowTotals(true)} />

      {total > 0 && (
        <div className="relative">
          <input value={query} onChange={(e) => setQuery(e.target.value)} maxLength={60} placeholder="🔍 Search your food"
            aria-label="Search your food" type="search"
            className="w-full rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900" />
        </div>
      )}
      </div>

      <div className="flex flex-col gap-3">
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
      ) : searching ? (
        <section className="flex flex-col gap-2">
          {found.length > 0 ? (
            <>
              <h2 className="px-1 text-xs font-bold tracking-wide text-zinc-500">FOUND ({found.length})</h2>
              {found.map(row)}
            </>
          ) : (
            <div className={`${card} flex flex-col items-center gap-2 py-6 text-center`}>
              <p className="font-semibold">Not on your list</p>
              <p className="text-xs text-zinc-500">Only food you added shows up here.</p>
              <Link href="/add" className={btnSoft}>✏️ Add it by name</Link>
            </div>
          )}
        </section>
      ) : (
        <>
          {!items.some((i) => i.status !== "in_kitchen") && (
            <p className="px-1 text-xs text-zinc-500">
              Tap <b>Finished</b> when you have used a food up, or <b>🗑 Toss</b> if you threw it away. This is how your savings are counted.
            </p>
          )}
          {groups.today.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="px-1 text-xs font-bold tracking-wide text-zinc-500">USE FIRST ({groups.today.length})</h2>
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
      </div>

      {undo && (
        <div className="fixed inset-x-0 bottom-24 z-40 md:bottom-6 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-zinc-900 px-4 py-3 text-sm text-white shadow-lg dark:bg-zinc-100 dark:text-zinc-900">
          <span className="truncate">{undo.text}</span>
          <button className="font-bold underline" onClick={() => {
            const it = items.find((i) => i.id === undo.id);
            if (it) replace(undoResolve(it));
            setUndo(null);
          }}>Undo</button>
        </div>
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
          <p className="mt-3 text-center text-xs text-zinc-500">
            This week: {stats.week.used} used, {stats.week.thrown} thrown away.
          </p>
        </Sheet>
      )}
    </main>
  );
}
