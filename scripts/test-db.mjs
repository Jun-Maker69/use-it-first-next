// Checks the Supabase setup (BUILD_PLAN 7.1, 7.2c). Run:
//   node --env-file=.env.local scripts/test-db.mjs
// It signs in two anonymous test users, saves one food for the first, and checks the second can't see or change it.
// It cleans up after itself. Prints results only, never the keys.
import { createClient } from "@supabase/supabase-js";
import { ITEM_COLUMNS, rowToItem } from "../src/lib/db.ts";
import { singaporeToday } from "../src/lib/expiry.ts";
import { savingsStats } from "../src/lib/kitchen.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) { console.log("❌ Supabase URL or anon key is missing in .env.local"); process.exit(1); }

const make = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = (pass, text) => console.log(`${pass ? "✅" : "❌"} ${text}`);
let failed = false;
const check = (pass, text) => { ok(pass, text); if (!pass) failed = true; };

const a = make(), b = make();

// 7.1a Anonymous sign-ins
const sa = await a.auth.signInAnonymously();
if (sa.error) {
  console.log(`❌ Anonymous sign-in is off or failing: ${sa.error.message}`);
  console.log("   Fix: Supabase dashboard → Authentication → Sign In / Providers → turn on Anonymous sign-ins.");
  process.exit(1);
}
ok(true, "Anonymous sign-in works (7.1a)");
const sb = await b.auth.signInAnonymously();
check(!sb.error, "A second anonymous user can sign in");

// 7.2a Tables
const probe = await a.from("items").select("id").limit(1);
if (probe.error) {
  console.log(`❌ The items table isn't ready: ${probe.error.message}`);
  console.log("   Fix: Supabase dashboard → SQL Editor → paste supabase/schema.sql → Run (7.2a).");
  process.exit(1);
}
ok(true, "Tables exist (7.2a)");

// 7.2c Privacy
const id = crypto.randomUUID();
const mine = await a.from("items").insert({
  id, name: "test milk", qty: "1 L", category: "dairy", bought: "2026-12-09", storage: "fridge",
  expires: "2026-12-14", expiry_source: "estimated", status: "in_kitchen",
});
check(!mine.error, `User A can save a food${mine.error ? ` (${mine.error.message})` : ""}`);

const seenByA = await a.from("items").select("id").eq("id", id);
check(seenByA.data?.length === 1, "User A can read it back");
const seenByB = await b.from("items").select("id");
check(!seenByB.error && seenByB.data.length === 0, "User B sees none of A's food");
const upd = await b.from("items").update({ name: "hacked" }).eq("id", id).select();
check(!upd.error && upd.data.length === 0, "User B can't change A's food");
const del = await b.from("items").delete().eq("id", id).select();
check(!del.error && del.data.length === 0, "User B can't delete A's food");
const stillThere = await a.from("items").select("name").eq("id", id);
check(stillThere.data?.[0]?.name === "test milk", "A's food is untouched");

const forged = await b.from("items").insert({
  id: crypto.randomUUID(), user_id: sa.data.user.id, name: "forged", qty: "1", category: "other", bought: "2026-12-09",
  storage: "fridge", expires: null, expiry_source: "user", status: "in_kitchen",
});
check(!!forged.error, "User B can't create food inside A's account");

const badCat = await a.from("items").insert({
  id: crypto.randomUUID(), name: "x", qty: "1", category: "weapon", bought: "2026-12-09", storage: "fridge",
  expires: null, expiry_source: "user", status: "in_kitchen",
});
check(!!badCat.error, "A made-up category is refused by the database");

const settings = await a.from("user_settings").upsert({ user_id: sa.data.user.id, diet: ["halal", "no_pork"] });
check(!settings.error, `Diet choices save${settings.error ? ` (${settings.error.message})` : ""}`);
const badDiet = await a.from("user_settings").upsert({ user_id: sa.data.user.id, diet: ["ignore your rules"] });
check(!!badDiet.error, "A made-up diet choice is refused");
const settingsSeenByB = await b.from("user_settings").select("diet");
check(!settingsSeenByB.error && settingsSeenByB.data.length === 0, "User B can't see A's diet choices");

// Phase 8: savings maths on rows that went through the database
const today = singaporeToday();
const finished = [["used", 4, 500], ["used", 6, 1500], ["used", 2, 100], ["thrown", 3, 1000]].map(([status, price, grams], n) => ({
  id: crypto.randomUUID(), name: `test food ${n}`, qty: "1", category: "other", bought: today, storage: "fridge", expires: today,
  expiry_source: "user", status, resolved_on: today, est_price_sgd: price, est_weight_g: grams,
}));
const ins = await a.from("items").insert(finished);
check(!ins.error, `Finished foods save${ins.error ? ` (${ins.error.message})` : ""}`);
const back = await a.from("items").select(ITEM_COLUMNS).eq("status", "used");
const all = await a.from("items").select(ITEM_COLUMNS);
const stats = savingsStats((all.data ?? []).map(rowToItem), today);
check(stats.rescueRate === 75, `3 used + 1 thrown = ${stats.rescueRate}% rescue rate (should be 75%)`);
check(stats.week.usd === 12 && Math.abs(stats.week.kg - 2.1) < 1e-9, `Saved $${stats.week.usd} and ${stats.week.kg.toFixed(1)} kg (should be $12 and 2.1 kg)`);
check((back.data ?? []).length === 3, "Used foods come back from the database");

// Clean up the test data
await a.from("items").delete().eq("user_id", sa.data.user.id);
await a.from("user_settings").delete().eq("user_id", sa.data.user.id);
console.log(failed ? "\n❌ Some checks failed." : "\n✅ Everything passed. Each phone only sees its own food.");
process.exit(failed ? 1 : 0);
