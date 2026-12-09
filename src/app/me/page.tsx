"use client";
// Me: diet choices, demo kitchen, about (BUILD_PLAN Phase 6).
import { useState } from "react";
import { ReminderSettings } from "../../components/ReminderSettings.tsx";
import { Skeleton } from "../../components/Skeleton.tsx";
import { btnSoft, card } from "../../components/Sheet.tsx";
import { singaporeToday } from "../../lib/expiry.ts";
import { demoKitchen } from "../../lib/kitchen.ts";
import { DIETS } from "../../lib/schemas.ts";
import { shelfLifeData } from "../../lib/shelf-life.ts";
import { clearAll, setDiet, setItems, useKitchen } from "../../lib/storage.ts";
import { setThemePref, useThemePref, type ThemePref } from "../../lib/theme.ts";

export default function Me() {
  const { diet, items, ready, mode } = useKitchen();
  const theme = useThemePref();
  const [confirmClear, setConfirmClear] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  if (!ready) return <Skeleton rows={3} />;

  return (
    <main className="flex flex-col gap-4 md:mx-auto md:w-full md:max-w-xl">
      <h1 className="text-xl font-bold">Me</h1>

      <section className={`${card} flex flex-col gap-2`}>
        <h2 className="font-semibold">Look</h2>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Light or dark">
          {([["system", "📱 Follow my phone"], ["light", "☀️ Light"], ["dark", "🌙 Dark"]] as Array<[ThemePref, string]>).map(([id, label]) => (
            <button key={id} role="radio" aria-checked={theme === id} onClick={() => setThemePref(id)}
              className={`rounded-xl border px-2 py-3 text-xs font-semibold ${theme === id ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-300 dark:border-zinc-700"}`}>
              {label}
            </button>
          ))}
        </div>
      </section>

      <section className={`${card} flex flex-col gap-2`}>
        <h2 className="font-semibold">Diet</h2>
        <p className="text-xs text-zinc-500">Recipes follow these. This can&apos;t promise allergy safety, so always check labels.</p>
        <div className="flex flex-wrap gap-2">
          {DIETS.map((d) => {
            const on = diet.includes(d);
            return (
              <button key={d} aria-pressed={on} onClick={() => setDiet(on ? diet.filter((x) => x !== d) : [...diet, d])}
                className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${on ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-300 dark:border-zinc-700"}`}>
                {d}
              </button>
            );
          })}
        </div>
      </section>

      <ReminderSettings />

      <section className={`${card} flex flex-col gap-2`}>
        <h2 className="font-semibold">Demo kitchen</h2>
        <p className="text-xs text-zinc-500">Fills the app with sample food and some finished food, so every screen has something to show.</p>
        <button className={btnSoft} onClick={() => {
          setItems((all) => [...all, ...demoKitchen(shelfLifeData, singaporeToday(), () => crypto.randomUUID())]);
          setNote("Demo kitchen added. Go to Home.");
        }}>Load demo kitchen</button>
        {note && <p className="text-xs text-emerald-600">{note}</p>}
      </section>

      <section className={`${card} flex flex-col gap-2`}>
        <h2 className="font-semibold">Clear everything</h2>
        <p className="text-xs text-zinc-500">Removes all {items.length} foods and your diet choices from this phone. This can&apos;t be undone.</p>
        {confirmClear ? (
          <div className="flex gap-2">
            <button className={`${btnSoft} flex-1 !text-red-600`} onClick={() => { clearAll(); setConfirmClear(false); setNote("Cleared."); }}>Yes, clear it all</button>
            <button className={`${btnSoft} flex-1`} onClick={() => setConfirmClear(false)}>Cancel</button>
          </div>
        ) : (
          <button className={btnSoft} onClick={() => setConfirmClear(true)}>Clear everything…</button>
        )}
      </section>

      <section className="px-1 text-xs text-zinc-500">
        <p><b>MakanFirst</b> helps you use your food before it goes off. Dates are estimates unless they come from a label. If food smells or looks off, throw it away.</p>
        <p className="mt-1">{mode === "cloud" ? "Your food list is saved in a private account for this phone. No sign-up needed." : "Your food list is saved on this phone only."}</p>
      </section>
    </main>
  );
}
