# MakanFirst

**Use your food before it goes off.** MakanFirst is a food-waste app for Singapore homes. Take a photo of your groceries, and the app works out when each food needs using, tells you what to eat first, and suggests recipes for the food that is about to expire.

**Try it:** [makanfirst.vercel.app](https://makanfirst.vercel.app) (works on a phone or a laptop; no sign-up). On the **Me** tab, tap **Load demo kitchen** to fill the app with sample food.

Built for the HackRift hackathon (Planet theme).

## What it does

- **Snap:** photograph groceries, and the AI lists each food with an estimated expiry date. You check the list, fix anything wrong, and confirm.
- **Scan a date:** photograph a printed date, and the app reads it. If the day and month could be swapped (01/02/2027), it asks you which one.
- **Use first:** Home shows your food in groups (Use first, This week, Later) with plain tags like "Expires tomorrow". Tap **Finished** when you use something up, or **Toss** if you throw it away.
- **Savings:** three cards show money saved, food rescued (kg) and the share of food used rather than thrown away.
- **Cook:** tick the food you want to use, pick a style (Local, Asian, Western, Japanese), and get three recipe ideas that follow your diet (Halal, vegetarian, no pork, and more).
- **Daily reminder:** one message each morning, for example "Your milk expires today." It works on Android and on iPhone once the app is added to the Home Screen.
- **Light, dark or follow device**, and a short search box to find a food fast.

## How the AI is used (and kept safe)

- Google Gemini reads photos, reads date labels and writes recipe ideas. **The app, not the AI, works out the expiry dates**, using a shelf-life table (about 50 common Singapore foods plus defaults for every food group). The AI's guess can only make a date sooner, never later, and it never makes up a printed date.
- Recipes come back as structured data. The server drops any dish that uses food you do not have, food that has expired, or food that breaks your diet.
- Safety checks: refuses questions that are not about food, ignores instructions hidden inside food names, and tells you to throw away food that looks or smells off. Results are in [`EVIDENCE.md`](EVIDENCE.md).
- Each phone gets its own private account with no sign-up. The database lets a phone see only its own food. The AI key stays on the server. Each phone can do 10 photo scans and 30 recipe requests per hour.
- Photos are sent to the AI and thrown away. They are not stored.

## Tech

Next.js (App Router, TypeScript, Tailwind), Google Gemini, Supabase (Postgres with row-level security, anonymous sign-in), Vercel (hosting and a daily cron job), Web Push for reminders.

## Run it yourself

You need Node.js and, for the AI, your own free Gemini key from [Google AI Studio](https://aistudio.google.com/apikey). Each person should use their own key.

```bash
git clone https://github.com/Jun-Maker69/use-it-first-next.git
cd use-it-first-next
npm install
cp .env.example .env.local     # then fill in the values
npm run dev                    # open http://localhost:3000
```

Without Supabase keys the app still runs and keeps your food in the browser. For the full version:

1. Create a free [Supabase](https://supabase.com) project, turn on **Anonymous sign-ins** (Authentication, Sign In / Providers), and run [`supabase/schema.sql`](supabase/schema.sql) in the SQL Editor.
2. Put these in `.env.local` (names only here; never commit real values):
   - `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-3.5-flash-lite`), optional `GEMINI_FALLBACK_MODEL`
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - Daily reminders (optional): `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`, optional `VAPID_SUBJECT`. Steps are in [`BUILD_PLAN.md`](BUILD_PLAN.md) section 12.1.

```bash
npm test          # unit tests (no network, no AI calls)
npm run lint
npm run build
node --env-file=.env.local scripts/test-db.mjs        # database privacy checks (needs Supabase)
node --env-file=.env.local scripts/test-safety.mjs    # 23 AI safety questions (uses your Gemini quota)
```

## Deploy

Import the repo into Vercel, add the same environment variables, and deploy. `vercel.json` runs the daily reminder job once a day (about 8 am Singapore time).

## More

- [`docs/PRD.md`](docs/PRD.md): the product on one page (problem, who it is for, where the AI is, what is built and next).
- [`docs/SCORING.md`](docs/SCORING.md): how MakanFirst meets each HackRift scoring criterion, and a 60-second way to try it.
- [`BUILD_PLAN.md`](BUILD_PLAN.md): the full plan, decisions, flow map and what was tested.
- [`EVIDENCE.md`](EVIDENCE.md): measured test results, and problems found and fixed along the way.
- Folders: `src/app` (screens and API routes), `src/lib` (date logic, AI calls, storage; most of it is unit tested), `src/data` (shelf-life tables), `supabase` (database setup), `scripts` (checks you can run).

*Expiry dates are estimates unless they come from a label. If food smells or looks off, throw it away.*
