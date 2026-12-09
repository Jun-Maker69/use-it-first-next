"use client";
// Snap: take or pick a photo → "Reading your groceries…" → Review → Confirm all (BUILD_PLAN 5.1, 6.1).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { AddForm } from "../../components/AddForm.tsx";
import { btnPrimary, btnSoft, card } from "../../components/Sheet.tsx";
import type { BoughtChoice } from "../../lib/bought.ts";
import { findDuplicate, moveStorage, singaporeToday } from "../../lib/expiry.ts";
import { applyBoughtChoice, emojiFor, labelTypeText, sourceLabel } from "../../lib/kitchen.ts";
import { shrinkPhoto } from "../../lib/resize.ts";
import { shelfLifeData } from "../../lib/shelf-life.ts";
import { setItems, useKitchen } from "../../lib/storage.ts";
import type { Item, LabelType, Storage } from "../../lib/types.ts";

type Step = "pick" | "loading" | "review";
type DateNote =
  | { kind: "busy" }
  | { kind: "message"; text: string }
  | { kind: "blurry"; text: string; date: string; labelType: LabelType; printedText: string | null }
  | { kind: "pick"; date: string; altDate: string; labelType: LabelType; printedText: string | null };

const BOUGHT: Array<{ id: BoughtChoice; label: string }> = [
  { id: "today", label: "Today" }, { id: "days", label: "2–3 days ago" }, { id: "week", label: "A week ago" },
];
const STORAGES: Array<{ id: Storage; label: string }> = [
  { id: "fridge", label: "Fridge" }, { id: "freezer", label: "Freezer" }, { id: "pantry", label: "Pantry" },
];
const field = "rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-800";

export default function Snap() {
  const router = useRouter();
  const { items: existing, ready } = useKitchen();
  const [step, setStep] = useState<Step>("pick");
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Item[]>([]);
  const [bought, setBought] = useState<BoughtChoice>("today");
  const [replace, setReplace] = useState<Set<string>>(new Set()); // draft ids that replace an old item
  const [keepBoth, setKeepBoth] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState<Record<string, DateNote>>({});
  const [showAdd, setShowAdd] = useState(false);
  const cameraRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const dateTarget = useRef<string | null>(null);

  if (!ready) return null;
  const today = singaporeToday();

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setError(null);
    setStep("loading");
    try {
      const form = new FormData();
      form.set("photo", await shrinkPhoto(file), "photo.jpg");
      form.set("bought", "today");
      const res = await fetch("/api/scan", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't read that, try again.");
      if (!data.items?.length) throw new Error(data.message ?? "No food found, try again.");
      setDraft(data.items);
      setBought("today");
      setStep("review");
    } catch (e) {
      setError(e instanceof TypeError ? "No internet. Try again when you're back online." : (e as Error).message);
      setStep("pick");
    }
  }

  const update = (id: string, patch: Partial<Item>) => setDraft((d) => d.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const drop = (id: string) => setDraft((d) => d.filter((i) => i.id !== id));

  async function scanDate(file: File | undefined) {
    const id = dateTarget.current;
    if (!file || !id) return;
    setNotes((n) => ({ ...n, [id]: { kind: "busy" } }));
    try {
      const form = new FormData();
      form.set("photo", await shrinkPhoto(file), "label.jpg");
      const res = await fetch("/api/scan-date", { method: "POST", body: form });
      const r = await res.json();
      if (!res.ok) throw new Error(r.error ?? "Couldn't read that, try again.");
      if (r.action === "use") {
        update(id, { expires: r.date, expirySource: "label", labelType: r.labelType, printedText: r.printedText, needsCheck: undefined });
        clearNote(id);
      } else if (r.action === "pick") {
        setNotes((n) => ({ ...n, [id]: { kind: "pick", date: r.date, altDate: r.altDate, labelType: r.labelType, printedText: r.printedText } }));
      } else if (r.action === "blurry") {
        setNotes((n) => ({ ...n, [id]: { kind: "blurry", text: r.message, date: r.date, labelType: r.labelType, printedText: r.printedText } }));
      } else {
        setNotes((n) => ({ ...n, [id]: { kind: "message", text: "Couldn't read it. Retake the photo or pick a date." } }));
      }
    } catch (e) {
      setNotes((n) => ({ ...n, [id]: { kind: "message", text: e instanceof TypeError ? "No internet." : (e as Error).message } }));
    }
  }
  const clearNote = (id: string) => setNotes((n) => Object.fromEntries(Object.entries(n).filter(([k]) => k !== id)));
  const setLabelDate = (id: string, date: string, labelType: LabelType, printedText: string | null) => {
    update(id, { expires: date, expirySource: "label", labelType, printedText, needsCheck: undefined });
    clearNote(id);
  };

  function confirmAll() {
    const removeIds = new Set<string>();
    for (const d of draft) {
      if (replace.has(d.id)) { const old = findDuplicate(existing, d.name); if (old) removeIds.add(old.id); }
    }
    const cleaned = draft.map((d) => ({ ...d, needsCheck: undefined }));
    setItems((all) => [...all.filter((i) => !removeIds.has(i.id)), ...cleaned]);
    router.push("/");
  }

  // ---------- screens ----------
  const back = (
    <div className="flex items-center gap-3">
      <Link href="/" className="text-2xl" aria-label="Back">←</Link>
      <h1 className="text-xl font-bold">{step === "review" ? "Check your food" : "Snap your food"}</h1>
    </div>
  );

  if (step === "loading") {
    return (
      <main className="flex flex-col gap-4">
        {back}
        <div className={`${card} flex flex-col items-center gap-3 py-12 text-center`}>
          <div className="animate-pulse text-5xl">🔍</div>
          <p className="font-semibold">Reading your groceries…</p>
          <p className="text-xs text-zinc-500">This takes a few seconds.</p>
        </div>
      </main>
    );
  }

  if (step === "pick") {
    return (
      <main className="flex flex-col gap-4">
        {back}
        <ul className={`${card} flex flex-col gap-1 text-sm`}>
          <li>💡 Use good light.</li>
          <li>🥕 Spread food out. Don&apos;t stack it.</li>
          <li>🏷️ Turn labels toward the camera.</li>
        </ul>
        <p className="text-xs text-zinc-500">You don&apos;t need to scan everything. Skip food you will surely finish in time.</p>
        {error && <p role="alert" className={`${card} !border-red-400 text-sm`}>{error}</p>}
        <button className={`${btnPrimary} py-4 text-base`} onClick={() => cameraRef.current?.click()}>📷 Take photo</button>
        <button className={btnSoft} onClick={() => uploadRef.current?.click()}>🖼️ Upload a photo</button>
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={uploadRef} type="file" accept="image/*" hidden onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = ""; }} />
        <Link href="/add" className="text-center text-sm text-zinc-500 underline">Or add one food by name</Link>
      </main>
    );
  }

  // review
  const dupOf = (i: Item) => findDuplicate(existing, i.name);
  const dupCards = draft.filter((i) => dupOf(i) && !replace.has(i.id) && !keepBoth.has(i.id));
  const checkCards = draft.filter((i) => i.needsCheck === "spoiled" || i.needsCheck === "low_confidence");

  return (
    <main className="flex flex-col gap-3">
      {back}
      <div>
        <div className="mb-1 text-xs font-semibold text-zinc-500">When did you buy it?</div>
        <div className="flex gap-2">
          {BOUGHT.map((b) => (
            <button key={b.id} aria-pressed={bought === b.id}
              onClick={() => { setDraft((d) => applyBoughtChoice(d, bought, b.id)); setBought(b.id); }}
              className={`flex-1 rounded-full border px-2 py-2 text-xs font-semibold ${bought === b.id ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-300 dark:border-zinc-700"}`}>
              {b.label}
            </button>
          ))}
        </div>
      </div>

      {dupCards.map((i) => (
        <div key={`dup-${i.id}`} className={`${card} !border-amber-500 text-sm`}>
          <p className="font-semibold">🥚 You already have {i.name}{dupOf(i)?.expires ? ` (until ${dupOf(i)!.expires})` : ""}.</p>
          <div className="mt-2 flex gap-2">
            <button className={`${btnSoft} flex-1`} onClick={() => setKeepBoth(new Set(keepBoth).add(i.id))}>Keep both</button>
            <button className={`${btnSoft} flex-1`} onClick={() => setReplace(new Set(replace).add(i.id))}>Replace old</button>
          </div>
        </div>
      ))}

      {checkCards.map((i) => (
        <div key={`chk-${i.id}`} className={`${card} !border-amber-500 text-sm`}>
          {i.needsCheck === "spoiled" ? (
            <>
              <p className="font-semibold">{emojiFor(i)} {i.name} looks bad{i.conditionSigns ? ` (${i.conditionSigns})` : ""}. Throw away?</p>
              <p className="text-xs text-zinc-500">If it smells or looks off, throw it away.</p>
              <div className="mt-2 flex gap-2">
                <button className={`${btnSoft} flex-1`} onClick={() => drop(i.id)}>Yes, throw away</button>
                <button className={`${btnSoft} flex-1`} onClick={() => update(i.id, { needsCheck: undefined })}>Keep</button>
              </div>
            </>
          ) : (
            <>
              <p className="font-semibold">{emojiFor(i)} Not sure about this one. What is it?</p>
              <input className={`${field} mt-2 w-full`} value={i.name} maxLength={60} onChange={(e) => update(i.id, { name: e.target.value })} aria-label="Food name" />
              <button className={`${btnSoft} mt-2 w-full`} onClick={() => update(i.id, { needsCheck: undefined })}>Looks right</button>
            </>
          )}
        </div>
      ))}

      <div className="flex flex-col gap-2">
        {draft.map((i) => {
          const note = notes[i.id];
          const kind = labelTypeText(i);
          return (
            <div key={i.id} className={`${card} flex flex-col gap-2 !p-2`}>
              <div className="flex items-center gap-2">
                <span className="text-2xl">{emojiFor(i)}</span>
                <input className={`${field} min-w-0 flex-1 font-semibold`} value={i.name} maxLength={60} onChange={(e) => update(i.id, { name: e.target.value })} aria-label="Food name" />
                <input className={`${field} w-24`} value={i.qty} maxLength={30} onChange={(e) => update(i.id, { qty: e.target.value })} aria-label="Amount" />
                <button onClick={() => drop(i.id)} aria-label={`Delete ${i.name}`} className="text-lg">🗑</button>
              </div>
              <div className="flex gap-1">
                {STORAGES.map((s) => (
                  <button key={s.id} aria-pressed={i.storage === s.id}
                    onClick={() => setDraft((d) => d.map((x) => (x.id === i.id ? moveStorage(shelfLifeData, x, s.id, today) : x)))}
                    className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold ${i.storage === s.id ? "bg-emerald-600 text-white" : "bg-zinc-100 dark:bg-zinc-800"}`}>{s.label}</button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input type="date" className={`${field} flex-1`} value={i.expires ?? ""} aria-label="Good until"
                  onChange={(e) => e.target.value && update(i.id, { expires: e.target.value, expirySource: "user", needsCheck: undefined })} />
                <button onClick={() => { dateTarget.current = i.id; dateRef.current?.click(); }}
                  className="rounded-lg bg-zinc-100 px-2 py-1.5 text-xs font-semibold dark:bg-zinc-800">📷 Scan date</button>
              </div>
              <div className="text-xs text-zinc-500">{sourceLabel(i)}{kind ? ` · ${kind}` : ""}{i.needsCheck === "no_date" ? " · no date yet, please pick one" : ""}</div>
              {note?.kind === "busy" && <p className="text-xs text-zinc-500">Reading the date…</p>}
              {note?.kind === "message" && <p className="text-xs text-red-600">{note.text}</p>}
              {note?.kind === "blurry" && (
                <div className="text-xs"><p className="text-red-600">{note.text}.</p>
                  <button className={`${btnSoft} mt-1 !py-2`} onClick={() => setLabelDate(i.id, note.date, note.labelType, note.printedText)}>Use {note.date}</button></div>
              )}
              {note?.kind === "pick" && (
                <div className="text-xs"><p className="font-semibold">Which date?</p>
                  <div className="mt-1 flex gap-2">
                    <button className={`${btnSoft} flex-1 !py-2`} onClick={() => setLabelDate(i.id, note.date, note.labelType, note.printedText)}>{note.date}</button>
                    <button className={`${btnSoft} flex-1 !py-2`} onClick={() => setLabelDate(i.id, note.altDate, note.labelType, note.printedText)}>{note.altDate}</button>
                  </div></div>
              )}
            </div>
          );
        })}
      </div>
      <input ref={dateRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { scanDate(e.target.files?.[0]); e.target.value = ""; }} />

      {showAdd ? (
        <div className={card}>
          <AddForm today={today} submitLabel="Add to this list" onAdd={(item) => { setDraft((d) => [...d, { ...item, bought: item.bought }]); setShowAdd(false); }} />
        </div>
      ) : (
        <button className={btnSoft} onClick={() => setShowAdd(true)}>＋ Add item</button>
      )}

      <div className="sticky bottom-4 mt-2">
        <button className={`${btnPrimary} w-full py-4 text-base shadow-lg`} onClick={confirmAll} disabled={draft.length === 0}>
          ✅ Confirm all ({draft.length})
        </button>
      </div>
    </main>
  );
}
