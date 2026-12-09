"use client";
// Recipe ideas as a list of cards. Tap one to open its details in a slide-up sheet (BUILD_PLAN Phase 6).
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Sheet, btnSoft, card } from "../../../components/Sheet.tsx";
import { COOK_REQUEST_KEY, type CookRequest as Request } from "../../../lib/cook-request.ts";
import { daysLeft, normalizeName, singaporeToday } from "../../../lib/expiry.ts";
import { groupOf } from "../../../lib/kitchen.ts";
import { FoodIcon } from "../../../components/FoodIcon.tsx";
import { leftOut, type Recipe, type RecipeResult } from "../../../lib/recipes.ts";
import { flushSaves, getKitchen, useKitchen } from "../../../lib/storage.ts";
import { authHeader } from "../../../lib/supabase.ts";

const BANDS = [
  "bg-emerald-100 dark:bg-emerald-900/40", "bg-amber-100 dark:bg-amber-900/40",
  "bg-sky-100 dark:bg-sky-900/40", "bg-rose-100 dark:bg-rose-900/40",
];
const MAX_ROUNDS = 3; // 3 ideas per round, up to 9 in all, to stay inside the free quota

function readRequest(): Request | null {
  try {
    const r = JSON.parse(window.sessionStorage.getItem(COOK_REQUEST_KEY) ?? "null");
    return r && typeof r.id === "string" && Array.isArray(r.ids) && r.ids.length > 0 ? r : null;
  } catch {
    return null;
  }
}

export default function Recipes() {
  const { items, ready } = useKitchen();
  const [req, setReq] = useState<Request | null | undefined>(undefined); // undefined = not read yet
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [rounds, setRounds] = useState(0);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null); // an error, or the AI's polite refusal
  const [checkLabels, setCheckLabels] = useState(false);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const lastId = useRef<string | null>(null); // which request was last sent to the AI
  const run = useRef(0); // makes an old, slower answer unable to replace a newer one

  const picked = useMemo(
    () => (req ? items.filter((i) => i.status === "in_kitchen" && req.ids.includes(i.id)) : []),
    [items, req],
  );

  /** One round of 3 dishes. Always uses the latest foods and diet, and waits for pending saves first. */
  async function fetchRound(r: Request, shown: string[]): Promise<{ ok: true; data: RecipeResult } | { ok: false; error: string }> {
    try {
      await flushSaves();
      const now = getKitchen();
      const chosen = now.items.filter((i) => i.status === "in_kitchen" && r.ids.includes(i.id));
      if (chosen.length === 0) return { ok: false, error: "That food isn't on your list any more. Go back and pick again." };
      // With a database the server loads the foods and diet itself (it only needs the ids). Otherwise we send them.
      const base = { mode: "recipe", style: r.style, question: "Dinner idea?", shown };
      const body = now.mode === "cloud"
        ? { ...base, itemIds: chosen.map((i) => i.id).slice(0, 200) }
        : { ...base, diet: now.diet, items: chosen.slice(0, 200).map((i) => ({ name: i.name, storage: i.storage, expires: i.expires, status: i.status })) };
      const res = await fetch("/api/chat", {
        method: "POST", headers: { "content-type": "application/json", ...(await authHeader()) }, body: JSON.stringify(body),
      });
      const data = await res.json();
      return res.ok ? { ok: true, data } : { ok: false, error: data.error ?? "Couldn't get recipes, try again." };
    } catch {
      return { ok: false, error: "No internet. Try again when you're back online." };
    }
  }

  async function load(r: Request, more: boolean) {
    const mine = ++run.current;
    setLoading(true);
    setMessage(null);
    const out = await fetchRound(r, more ? recipes.map((x) => x.name).slice(0, 12) : []);
    if (mine !== run.current) return; // a newer request has taken over
    if (!out.ok) setMessage(out.error);
    else if (out.data.refusal) setMessage(out.data.refusal);
    else {
      const fresh = out.data.recipes.filter((x) => !(more ? recipes : []).some((y) => normalizeName(y.name) === normalizeName(x.name)));
      if (fresh.length === 0 && !more) setMessage("No recipe fits. Try other food or another style.");
      else if (fresh.length === 0) setMessage("No more ideas for this food. Try ticking other food.");
      setRecipes((prev) => (more ? [...prev, ...fresh] : fresh));
      setRounds((n) => (more ? n + 1 : 1));
      setCheckLabels((c) => (more ? c : false) || out.data.checkLabels);
    }
    setLoading(false);
  }

  // Runs every time this screen is shown, including when the app brings back a kept-alive copy.
  // A new tap on "Get recipes" has a new id, so it starts over from scratch; the same id keeps what is shown.
  useEffect(() => {
    if (!ready) return;
    const r = readRequest();
    // This effect copies the request from the browser tab's storage (an outside source), which is what effects are for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReq(r);
    if (!r) { setLoading(false); return; }
    if (r.id === lastId.current) return;
    lastId.current = r.id;
    setRecipes([]); setRounds(0); setOpenIndex(null); setCheckLabels(false);
    void load(r, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const today = ready ? singaporeToday() : "";
  const expiredNames = picked.filter((i) => i.expires != null && daysLeft(i.expires, today) < 0).map((i) => i.name);
  const open = openIndex != null ? recipes[openIndex] : null;
  const itemFor = (name: string) => picked.find((i) => normalizeName(i.name) === normalizeName(name));
  const urgent = (r: Recipe) => r.uses.some((u) => { const i = itemFor(u); return i != null && groupOf(i, today) === "today" && (i.expires == null || daysLeft(i.expires, today) >= 0); });

  return (
    <main className="flex flex-col gap-3 md:mx-auto md:w-full md:max-w-xl">
      <div className="flex items-center gap-3">
        <Link href="/cook" className="text-2xl" aria-label="Back to Cook">←</Link>
        <h1 className="text-xl font-bold">Recipe ideas</h1>
      </div>

      {req === null && (
        <div className={`${card} flex flex-col items-center gap-3 py-8 text-center`}>
          <p className="font-semibold">Pick some food first.</p>
          <Link href="/cook" className={btnSoft}>Go to Cook</Link>
        </div>
      )}

      {req && (
        <div className="flex flex-wrap items-center gap-1.5 px-1 text-xs">
          <span className="text-zinc-500">Using</span>
          {picked.map((i) => (
            <span key={i.id} className="inline-flex items-center gap-1 rounded-full border border-zinc-200 py-0.5 pl-1 pr-2 dark:border-zinc-700">
              <FoodIcon item={i} size="sm" />{i.name}
            </span>
          ))}
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-semibold dark:bg-zinc-800">{req.style} style</span>
        </div>
      )}
      {expiredNames.length > 0 && (
        <p className="w-fit rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
          {expiredNames.join(", ")} {expiredNames.length === 1 ? "is" : "are"} expired, so I left {expiredNames.length === 1 ? "it" : "them"} out
        </p>
      )}

      {recipes.map((r, n) => {
        const skipped = leftOut(r, picked.map((i) => i.name));
        return (
          <button key={`${r.name}-${n}`} onClick={() => setOpenIndex(n)} aria-label={`${r.name}, open recipe`}
            className={`${card} overflow-hidden !p-0 text-left active:scale-[.99]`}>
            <div className={`flex items-center gap-3 px-4 py-3 ${BANDS[n % BANDS.length]}`}>
              <span className="text-4xl">{r.emoji}</span>
              <span className="text-base font-bold leading-tight">{r.name}</span>
            </div>
            <div className="flex flex-col gap-2 px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-full border border-zinc-200 px-2 py-0.5 font-semibold dark:border-zinc-700">⏱ {r.minutes} min</span>
                {r.uses.map((u) => {
                  const it = itemFor(u) ?? { name: u, category: "other" as const };
                  return (
                    <span key={u} className="inline-flex items-center gap-1 rounded-full border border-zinc-200 py-0.5 pl-1 pr-2 dark:border-zinc-700">
                      <FoodIcon item={it} size="sm" />{u}
                    </span>
                  );
                })}
              </div>
              {urgent(r) && <span className="w-fit rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">⏰ Uses food that expires soon</span>}
              {skipped.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-zinc-500">
                  <span>Left out</span>
                  {skipped.map((x) => <span key={x} className="rounded-full bg-zinc-100 px-2 py-0.5 dark:bg-zinc-800">{x}</span>)}
                </div>
              )}
            </div>
          </button>
        );
      })}

      {loading && (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Thinking of dishes">
          <p className="text-center text-sm font-semibold">🍳 Thinking of dishes…</p>
          {[0, 1, 2].slice(0, recipes.length > 0 ? 1 : 3).map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
          ))}
        </div>
      )}

      {message && !loading && (
        <div role="status" className={`${card} text-sm ${recipes.length === 0 ? "!border-red-400" : ""}`}>{message}</div>
      )}

      {!loading && req && (
        <div className="flex flex-col gap-2">
          {recipes.length > 0 && rounds < MAX_ROUNDS && (
            <button className={btnSoft} onClick={() => load(req, true)}>Show more ideas</button>
          )}
          {recipes.length === 0 && <button className={btnSoft} onClick={() => load(req, false)}>Try again</button>}
        </div>
      )}

      {open && (
        <Sheet title={`${open.emoji} ${open.name}`} onClose={() => setOpenIndex(null)}>
          <div className="flex flex-col gap-4 text-sm">
            <p className="text-xs font-semibold text-zinc-500">⏱ {open.minutes} min · {req?.style} style</p>

            <section>
              <h3 className="mb-1 text-xs font-bold tracking-wide text-zinc-500">INGREDIENTS (YOU HAVE THESE)</h3>
              <ul className="flex flex-col gap-1">
                {(open.ingredients.length > 0 ? open.ingredients : open.uses).map((x, n) => <li key={n}>✅ {x}</li>)}
              </ul>
            </section>

            {open.basics.length > 0 && (
              <section>
                <h3 className="mb-1 text-xs font-bold tracking-wide text-zinc-500">BASICS (YOU PROBABLY HAVE THESE)</h3>
                <ul className="flex flex-col gap-1">{open.basics.map((x, n) => <li key={n}>🧂 {x}</li>)}</ul>
              </section>
            )}

            <section>
              <h3 className="mb-1 text-xs font-bold tracking-wide text-zinc-500">STEPS</h3>
              <ol className="flex flex-col gap-2">
                {open.steps.map((x, n) => (
                  <li key={n} className="flex gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">{n + 1}</span>
                    <span>{x}</span>
                  </li>
                ))}
              </ol>
            </section>

            {checkLabels && <p className="rounded-xl bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">Always check the labels.</p>}
            <p className="text-xs text-zinc-500">If food smells or looks off, throw it away.</p>
          </div>
        </Sheet>
      )}
    </main>
  );
}
