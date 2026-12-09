// Checks the hourly limits and the sign-in rule (BUILD_PLAN 9.2, 11 "Limits"). No Gemini calls are made. Run:
//   node --env-file=.env.local scripts/test-limits.mjs
// Needs supabase/schema.sql to have been run again after 9 Dec (it adds consume_ai_quota). Prints results only.
import { createClient } from "@supabase/supabase-js";
import { POST as scan } from "../src/app/api/scan/route.ts";
import { POST as chat } from "../src/app/api/chat/route.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) { console.log("❌ Supabase URL or anon key is missing in .env.local"); process.exit(1); }
let failed = false;
const check = (pass, text) => { console.log(`${pass ? "✅" : "❌"} ${text}`); if (!pass) failed = true; };

const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const signed = await sb.auth.signInAnonymously();
if (signed.error) { console.log(`❌ Anonymous sign-in failed: ${signed.error.message}`); process.exit(1); }
const token = signed.data.session.access_token;

const probe = await sb.rpc("consume_ai_quota", { p_kind: "chat", p_limit: 0 });
if (probe.error) {
  console.log(`❌ consume_ai_quota isn't in the database yet: ${probe.error.message}`);
  console.log("   Fix: Supabase → SQL Editor → paste the new supabase/schema.sql → Run.");
  process.exit(1);
}
check(probe.data === false, "A limit of 0 refuses straight away");

// A tiny file that starts like a JPEG: the route accepts it as a photo, but the limit stops it before Gemini.
const photoRequest = (headers) => {
  const form = new FormData();
  form.set("photo", new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])]), "x.jpg");
  return new Request("http://test/api/scan", { method: "POST", body: form, headers });
};
const noSignIn = await scan(photoRequest({}));
check(noSignIn.status === 401, `A scan with no sign-in is refused (HTTP ${noSignIn.status})`);
const fakeToken = await scan(photoRequest({ authorization: "Bearer not-a-real-token" }));
check(fakeToken.status === 401, `A scan with a fake sign-in is refused (HTTP ${fakeToken.status})`);
const chatNoSignIn = await chat(new Request("http://test/api/chat", {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ mode: "recipe", question: "hi", items: [{ name: "egg", storage: "fridge", expires: null, status: "in_kitchen" }] }),
}));
check(chatNoSignIn.status === 401, `A chat with no sign-in is refused (HTTP ${chatNoSignIn.status})`);

// 10 scans allowed, the 11th refused
const results = [];
for (let n = 0; n < 11; n++) results.push((await sb.rpc("consume_ai_quota", { p_kind: "scan", p_limit: 10 })).data);
check(results.slice(0, 10).every((r) => r === true), "The first 10 scans in an hour are allowed");
check(results[10] === false, "The 11th scan in an hour is refused");

const eleventh = await scan(photoRequest({ authorization: `Bearer ${token}` }));
const body = await eleventh.json();
check(eleventh.status === 429, `The scan route answers HTTP ${eleventh.status} (should be 429)`);
check(/hourly limit/i.test(body.error ?? ""), `Friendly message: "${body.error}"`);

// Other kinds have their own count
const chatOk = await sb.rpc("consume_ai_quota", { p_kind: "chat", p_limit: 30 });
check(chatOk.data === true, "Chats are counted separately from scans");
const badKind = await sb.rpc("consume_ai_quota", { p_kind: "hack", p_limit: 30 });
check(badKind.data === false, "A made-up kind is refused");

// Nobody can reset their own count
const tamperInsert = await sb.from("ai_usage").insert({ kind: "scan" });
check(!!tamperInsert.error, "Users can't add usage rows themselves");
const tamperDelete = await sb.from("ai_usage").delete().eq("kind", "scan").select();
check(!tamperDelete.error ? tamperDelete.data.length === 0 : true, "Users can't delete their usage rows");
const still = await sb.rpc("consume_ai_quota", { p_kind: "scan", p_limit: 10 });
check(still.data === false, "The scan limit still holds after trying to delete the count");

const mine = await sb.from("ai_usage").select("kind");
check(!mine.error && mine.data.length >= 11, "Users can read their own usage");

console.log(failed ? "\n❌ Some checks failed." : "\n✅ Everything passed. Limits hold and sign-in is required.");
process.exit(failed ? 1 : 0);
