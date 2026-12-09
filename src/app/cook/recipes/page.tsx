"use client";
// Recipe results on their own page, so nothing jumps around on the Cook screen (BUILD_PLAN Phase 6).
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { btnSoft, card } from "../../../components/Sheet.tsx";
import { COOK_REQUEST_KEY, type CookRequest as Request } from "../../../lib/cook-request.ts";
import { authHeader } from "../../../lib/supabase.ts";
import { useKitchen } from "../../../lib/storage.ts";

type Result = { ok: boolean; text: string };

function readRequest(): Request | null {
  try {
    const r = JSON.parse(window.sessionStorage.getItem(COOK_REQUEST_KEY) ?? "null");
    return r && Array.isArray(r.ids) && r.ids.length > 0 ? r : null;
  } catch {
    return null;
  }
}

export default function Recipes() {
  const { items, diet, ready, mode } = useKitchen();
  const [result, setResult] = useState<Result | null>(null);
  const started = useRef(false);
  const req = useMemo(() => (ready ? readRequest() : undefined), [ready]); // undefined = not read yet
  const loading = !!req && result === null;

  async function fetchRecipes(r: Request): Promise<Result> {
    try {
      const chosen = items.filter((i) => i.status === "in_kitchen" && r.ids.includes(i.id));
      // With a database the server loads the foods itself (it only needs the ids). Otherwise we send the foods.
      const body = mode === "cloud"
        ? { mode: "recipe", style: r.style, question: "Dinner idea?", itemIds: chosen.map((i) => i.id).slice(0, 200) }
        : {
            mode: "recipe", style: r.style, diet, question: "Dinner idea?",
            items: chosen.slice(0, 200).map((i) => ({ name: i.name, storage: i.storage, expires: i.expires, status: i.status })),
          };
      const res = await fetch("/api/chat", {
        method: "POST", headers: { "content-type": "application/json", ...(await authHeader()) }, body: JSON.stringify(body),
      });
      const data = await res.json();
      return res.ok ? { ok: true, text: String(data.answer).replace(/\*\*/g, "") } : { ok: false, text: data.error ?? "Couldn't get recipes, try again." };
    } catch {
      return { ok: false, text: "No internet. Try again when you're back online." };
    }
  }

  // Ask once when the page opens (the ref stops a second call in dev mode).
  useEffect(() => {
    if (!req || started.current) return;
    started.current = true;
    fetchRecipes(req).then(setResult);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [req]);

  return (
    <main className="flex flex-col gap-4 md:mx-auto md:w-full md:max-w-xl">
      <div className="flex items-center gap-3">
        <Link href="/cook" className="text-2xl" aria-label="Back to Cook">←</Link>
        <h1 className="text-xl font-bold">Your recipe</h1>
      </div>

      {req === null && (
        <div className={`${card} flex flex-col items-center gap-3 py-8 text-center`}>
          <p className="font-semibold">Pick some food first.</p>
          <Link href="/cook" className={btnSoft}>Go to Cook</Link>
        </div>
      )}

      {loading && (
        <div className={`${card} flex flex-col items-center gap-3 py-12 text-center`}>
          <div className="animate-pulse text-5xl">🍳</div>
          <p className="font-semibold">Thinking of a dish…</p>
        </div>
      )}

      {result && (
        <div className={`${card} ${result.ok ? "" : "!border-red-400"}`}>
          <div className="whitespace-pre-wrap text-sm leading-relaxed">{result.text}</div>
        </div>
      )}

      {req && !loading && result && (
        <button className={btnSoft} onClick={() => { setResult(null); fetchRecipes(req).then(setResult); }}>{result.ok ? "Try another idea" : "Try again"}</button>
      )}
    </main>
  );
}
