// Checks the daily-reminder setup in the database (BUILD_PLAN Phase 12). Run:
//   node --env-file=.env.local scripts/test-reminders.mjs
// Needs: the updated supabase/schema.sql run, and CRON_SECRET in .env.local (the same value you put in Supabase and Vercel).
// It makes two test users, saves one due food and one fake push address for the first, and checks who can see what.
// It cleans up after itself and never prints secrets. It makes no Gemini calls and sends no real notifications.
import { createClient } from "@supabase/supabase-js";
import { GET as cron } from "../src/app/api/cron/reminders/route.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, secret = process.env.CRON_SECRET;
if (!url || !key) { console.log("❌ Supabase URL or anon key is missing in .env.local"); process.exit(1); }
if (!secret || secret.length < 16) { console.log("❌ CRON_SECRET is missing (or shorter than 16 letters) in .env.local"); process.exit(1); }
let failed = false;
const check = (pass, text) => { console.log(`${pass ? "✅" : "❌"} ${text}`); if (!pass) failed = true; };
const make = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Singapore", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const a = make(), b = make(), anon = make();
const sa = await a.auth.signInAnonymously(), sb = await b.auth.signInAnonymously();
if (sa.error || sb.error) { console.log("❌ Anonymous sign-in failed"); process.exit(1); }

const probe = await anon.rpc("get_due_reminders", { p_secret: "wrong-secret-wrong-secret", p_today: today });
if (probe.error && /does not exist|could not find/i.test(probe.error.message)) {
  console.log("❌ The reminder setup is not in the database yet.");
  console.log("   Fix: Supabase → SQL Editor → paste the new supabase/schema.sql → Run.");
  process.exit(1);
}
check(!!probe.error, "A wrong secret is refused by the database");
const none = await anon.rpc("get_due_reminders", { p_secret: "", p_today: today });
check(!!none.error, "An empty secret is refused");

const good = await anon.rpc("get_due_reminders", { p_secret: secret, p_today: today });
if (good.error) {
  console.log(`❌ The right secret was refused: ${good.error.message}`);
  console.log("   Fix: in the SQL Editor run:  insert into app_secrets (name, value) values ('cron', 'YOUR CRON_SECRET') on conflict (name) do update set value = excluded.value;");
  process.exit(1);
}
check(true, "The right secret is accepted");

const endpoint = `https://push.example.com/test-${crypto.randomUUID()}`;
const sub = await a.from("push_subscriptions").insert({ endpoint, p256dh: "p".repeat(40), auth: "a".repeat(16) });
check(!sub.error, `A phone can save its reminder address${sub.error ? ` (${sub.error.message})` : ""}`);
const bad = await a.from("push_subscriptions").insert({ endpoint: "http://insecure.example.com/not-https-address", p256dh: "p".repeat(40), auth: "a".repeat(16) });
check(!!bad.error, "A non-https address is refused");

const food = (name, days) => ({
  id: crypto.randomUUID(), name, qty: "1", category: "other", bought: today, storage: "fridge",
  expires: new Date(Date.parse(today) + days * 86400000).toISOString().slice(0, 10), expiry_source: "user", status: "in_kitchen",
});
const ins = await a.from("items").insert([food("test milk", -1), food("test spinach", 0), food("test rice", 30)]);
check(!ins.error, "Test foods saved");

const due = await anon.rpc("get_due_reminders", { p_secret: secret, p_today: today });
const mine = (due.data ?? []).find((r) => r.endpoint === endpoint);
check(!!mine, "The daily job finds this phone");
check(mine?.due_count === 2, `It counts 2 foods to use first (expired yesterday and today), not the one 30 days away (got ${mine?.due_count})`);
check(JSON.stringify(mine?.names) === JSON.stringify(["test milk", "test spinach"]), `Names come soonest first: ${JSON.stringify(mine?.names)}`);
check(JSON.stringify(mine?.days) === JSON.stringify([-1, 0]), `Days left come with them (-1 = expired yesterday, 0 = today): ${JSON.stringify(mine?.days)}`);

const seenByB = await b.from("push_subscriptions").select("endpoint");
check(!seenByB.error && seenByB.data.length === 0, "Another user can't see this phone's address");
const secrets = await a.from("app_secrets").select("value");
check(!secrets.error ? secrets.data.length === 0 : true, "Users can't read the shared secret");
const secretsWrite = await a.from("app_secrets").insert({ name: "cron", value: "hacked-hacked-hacked" });
check(!!secretsWrite.error, "Users can't change the shared secret");

const wrongForget = await anon.rpc("forget_push_endpoint", { p_secret: "wrong-secret-wrong-secret", p_endpoint: endpoint });
check(!!wrongForget.error, "Removing an address needs the secret");
const forget = await anon.rpc("forget_push_endpoint", { p_secret: secret, p_endpoint: endpoint });
const after = await a.from("push_subscriptions").select("endpoint").eq("endpoint", endpoint);
check(!forget.error && after.data?.length === 0, "The job can remove an address that is gone");

// The daily-job route itself
const noHeader = await cron(new Request("http://test/api/cron/reminders"));
check(noHeader.status === 401, `The daily-job page refuses a visit with no secret (HTTP ${noHeader.status})`);
const wrongHeader = await cron(new Request("http://test/api/cron/reminders", { headers: { authorization: "Bearer not-the-real-secret-at-all" } }));
check(wrongHeader.status === 401, `...and a wrong secret (HTTP ${wrongHeader.status})`);

await a.from("items").delete().eq("user_id", sa.data.user.id);
await a.from("push_subscriptions").delete().eq("user_id", sa.data.user.id);
console.log(failed ? "\n❌ Some checks failed." : "\n✅ Everything passed. Reminders are set up safely.");
process.exit(failed ? 1 : 0);
