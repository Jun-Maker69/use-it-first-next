"use client";
// Add one food by typing its name (BUILD_PLAN 4.4 #11).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ResetOnLeave } from "../../components/ResetOnLeave.tsx";
import { AddForm } from "../../components/AddForm.tsx";
import { Skeleton } from "../../components/Skeleton.tsx";
import { btnPrimary, btnSoft, card } from "../../components/Sheet.tsx";
import { findDuplicate, singaporeToday } from "../../lib/expiry.ts";
import { formatDay } from "../../lib/kitchen.ts";
import { setItems, useKitchen } from "../../lib/storage.ts";
import type { Item } from "../../lib/types.ts";

function AddScreen() {
  const router = useRouter();
  const { items, ready } = useKitchen();
  const [pending, setPending] = useState<{ item: Item; old: Item } | null>(null);
  if (!ready) return <Skeleton rows={3} />;

  const save = (item: Item, removeId?: string) => {
    setItems((all) => [...all.filter((i) => i.id !== removeId), item]);
    router.push("/");
  };

  return (
    <main className="flex flex-col gap-4 md:mx-auto md:w-full md:max-w-xl">
      <div className="flex items-center gap-3">
        <Link href="/" className="text-2xl" aria-label="Back">←</Link>
        <h1 className="text-xl font-bold">Add by name</h1>
      </div>

      {pending ? (
        <div className={`${card} flex flex-col gap-3`}>
          <p className="font-semibold">You already have {pending.old.name}{pending.old.expires ? ` (until ${formatDay(pending.old.expires)})` : ""}.</p>
          <button className={btnPrimary} onClick={() => save(pending.item)}>Keep both</button>
          <button className={btnSoft} onClick={() => save(pending.item, pending.old.id)}>Replace old</button>
        </div>
      ) : (
        <AddForm today={singaporeToday()} submitLabel="Add to my list" onAdd={(item) => {
          const old = findDuplicate(items, item.name);
          if (old) setPending({ item, old }); else save(item);
        }} />
      )}
    </main>
  );
}

export default function AddByName() {
  return (
    <ResetOnLeave>
      <AddScreen />
    </ResetOnLeave>
  );
}
