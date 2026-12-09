"use client";
// The "Reminders" box on the Me tab (BUILD_PLAN Phase 12).
import { useEffect, useState } from "react";
import { currentlyOn, reminderSupport, sendTest, turnOff, turnOn, type ReminderSupport } from "../lib/push-client.ts";
import { useKitchen } from "../lib/storage.ts";
import { btnPrimary, btnSoft, card } from "./Sheet.tsx";

export function ReminderSettings() {
  const { mode, ready } = useKitchen();
  const [support, setSupport] = useState<ReminderSupport | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    // Reads what this phone can do (browser facts), which only exists after the page is on the phone.
    /* eslint-disable react-hooks/set-state-in-effect */
    const s = reminderSupport();
    setSupport(s);
    if (s === "ready") void currentlyOn().then(setOn);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  if (!ready || support === null || support === "no-key") return null; // no reminder key yet: show nothing
  if (mode !== "cloud") {
    return (
      <section className={`${card} flex flex-col gap-1`}>
        <h2 className="font-semibold">Daily reminder</h2>
        <p className="text-xs text-zinc-500">Reminders need the online account, which is not reachable right now.</p>
      </section>
    );
  }

  return (
    <section className={`${card} flex flex-col gap-2`}>
      <h2 className="font-semibold">Daily reminder</h2>
      <p className="text-xs text-zinc-500">Get one message each morning when food needs using first. No message on days when nothing is due.</p>

      {support === "needs-install" && (
        <ol className="list-decimal pl-5 text-sm">
          <li>Tap the Share button in Safari.</li>
          <li>Tap <b>Add to Home Screen</b>.</li>
          <li>Open MakanFirst from your Home Screen, and come back here.</li>
        </ol>
      )}
      {support === "unsupported" && <p className="text-sm">This browser can&apos;t show reminders. Try Chrome on Android, or Safari on iPhone.</p>}

      {support === "ready" && (
        <>
          {on ? (
            <div className="flex gap-2">
              <button className={`${btnSoft} flex-1`} disabled={busy}
                onClick={async () => { setBusy(true); setNote(await sendTest()); setBusy(false); }}>Send a test</button>
              <button className={`${btnSoft} flex-1`} disabled={busy}
                onClick={async () => { setBusy(true); await turnOff(); setOn(false); setNote("Reminders are off."); setBusy(false); }}>Turn off</button>
            </div>
          ) : (
            <button className={btnPrimary} disabled={busy}
              onClick={async () => {
                setBusy(true);
                const err = await turnOn();
                setOn(err === null);
                setNote(err ?? "Reminders are on. Tap Send a test to check.");
                setBusy(false);
              }}>🔔 Turn on daily reminders</button>
          )}
          {note && <p role="status" className="text-xs text-zinc-600 dark:text-zinc-300">{note}</p>}
        </>
      )}
    </section>
  );
}
