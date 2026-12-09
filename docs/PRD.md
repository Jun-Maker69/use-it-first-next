# MakanFirst: product summary (PRD)

*Written 10 Dec 2026 for the HackRift judges. "Makan" means "eat". Live app: [makanfirst.vercel.app](https://makanfirst.vercel.app).*

## 1. The problem

- Singapore generated about 790,000 tonnes of food waste in 2025, and 82% of it was burned. Households throw away an estimated S$342 million of uneaten food a year. Food is about half of household rubbish, and more than half of that is avoidable (NEA household waste study).
- Our own survey of 14 Singapore households (85.7% in HDB flats): **11 of 14 throw food away at least a few times a month.** The reasons: forgetting items at the back of the fridge, produce spoiling early, and not knowing what to cook with the odds and ends.

*These numbers come from the team's write-up. The team should add the source links.*

## 2. Who it is for

The person who shops and cooks for a busy family in a Singapore home. They are not technical, so the app must be simple enough for anyone at home to use. Many households also need a diet: Halal, vegetarian, no pork, and so on.

## 3. The solution

Take a photo of your groceries (or type a food's name). MakanFirst shows what to use first, reminds you each morning, and suggests recipes for the food that is about to expire.

| Need from the survey | What MakanFirst does |
|---|---|
| "I forget what is in the fridge" | **Use First** list: food sorted into Use First, This Week and Later, with plain tags like "Expires tomorrow". A search box answers "do we already have bananas?" |
| "It spoils before I use it" | A **daily reminder**: "Your milk expires today." |
| "I don't know what to cook" | **Cook**: tick the food to use and get 3 recipe ideas that follow your diet, in Local, Asian, Western or Japanese style |
| "Am I really making a difference?" | **Savings cards**: money saved (S$), food rescued (kg) and the share of food used rather than thrown away. Tap **Finished** or **Toss** as food leaves the fridge |

## 4. Where the AI is, and where it is not

- **Google Gemini does the reading and the writing:** it reads grocery photos, reads printed dates on labels, and writes recipe ideas.
- **The app does the deciding.** Expiry dates come from a shelf-life table for about 50 common Singapore foods plus defaults for every food group. The AI can only make a date sooner, never later, and it never invents a printed date. If a date could be read two ways (01/02/2027), the app asks the person.
- **The person stays in control.** Every scan ends on a check screen where any name, amount or date can be fixed.
- **Guardrails:** the AI only answers about food, ignores instructions hidden in food names, and never uses expired food or food that breaks a diet in a recipe (the server checks each dish again). Food that looks or smells off is always "throw it away".

## 5. Why it is different

- AI where it helps (reading, recipes), plain code where it must be right (dates, savings, safety).
- Built for Singapore: local foods, Singapore time, Halal and other diets, and four recipe styles.
- Handles real kitchens: opened packs, thawed food, the same food bought twice, and food bought days ago.
- Very simple: three tabs, plain words, no sign-up, and it works on iPhone and Android.
- Private by design: each phone has its own private account, and photos are sent to the AI and thrown away.

## 6. What is built, and what is next

**Built and live:** photo and name entry, label date scan, check screen, Use First list, Finished and Toss with Undo, savings cards, search, recipes with diets, daily reminder, light and dark mode, demo kitchen.

**Next:** receipt import, family sharing, email login so food follows you to a new phone, an "I cooked this" button, more languages (Chinese, Malay, Tamil), sharing extra food with neighbours, and a weekly savings summary.

## 7. Expected impact (an illustration, not a measurement)

We have not yet measured how much food the app saves in real homes, so we do not claim a result. Here is what we expect, with the assumptions written out so anyone can check the maths.

- Each food the app helps someone use up instead of throw away saves about **S$3 and 0.4 kg**. This is a little below the average in the app's own food table (about S$3.50 and 0.5 kg per food), so it is a cautious guess.
- A year has 52 weeks.

| What-if: foods rescued per week in one home | Saved per home per year | If 1,000 homes did this |
|---|---|---|
| 1 food | about S$156 and 21 kg | about S$156,000 and 21 tonnes |
| 2 foods | about S$312 and 42 kg | about S$312,000 and 42 tonnes |
| 3 foods | about S$468 and 62 kg | about S$468,000 and 62 tonnes |

How to read it: our survey shows homes throw food away at least a few times a month, and the national figure is S$342 million a year. One rescued food a week is a small step for one home, and it adds up across many homes. The sample numbers shown in the demo kitchen are made-up sample data, not results.

**How we will test it next:** ask about 20 households to use the app for four weeks. The app already counts what each home used and what it threw away, so we can compare their "Finished" and "Toss" counts, and ask how often they threw food away before.

## 8. How we will know it works

- **Today:** the app counts what was used and what was thrown away, so every user gets their own number.
- **Not measured yet:** how much waste the app really prevents. That needs real households over several weeks. We say so openly, and it is our next step.
- **Measured so far:** safety, privacy, limits and behaviour tests. See [EVIDENCE.md](../EVIDENCE.md).

## 9. Limits and risks

| Risk | What we did |
|---|---|
| The AI misreads food | Check screen; look-alike food is easy to fix in one tap |
| The AI gives unsafe advice | Safety rules, server checks, tested with tricky questions |
| Free plan limits | Each phone: 10 photo scans and 30 recipe requests an hour; a backup AI model; clear messages when a limit is reached |
| Privacy | Private accounts, a database that shows each phone only its own food, no photos stored, secret keys kept on the server |
| Cost | Runs on free plans today. At scale it would need a paid AI plan, which is the first cost to plan for |

## 10. What we built, and what we used

**Built by our team during the event.** The whole app: the screens, the AI connection and its safety checks, the date and shelf-life logic, the savings maths, the private database and its rules, the daily reminders, 69 automated tests, and these docs. That is over 4,000 lines of code in `src/`. The full history is public in this repo. The project was set up on 8 Dec (the first commit is the starter template), and nearly all of the code was written on 9 and 10 Dec.

**What we decided.** What to build, how it should look and behave, which AI rules to enforce, and what to cut to keep it simple. We tested it on real phones.

**What we used** (all welcome under the HackRift brief):
- **AI model:** Google Gemini (through its public API) for photos, labels and recipes.
- **AI-assisted coding:** Kiro Crew helped us write and test the code.
- **Open-source tools:** Next.js, React, Tailwind CSS, Zod, the Supabase client, and the web-push library.
- **Starter template:** the standard Next.js starter (`create-next-app`).
- **Free services:** Supabase (database) and Vercel (hosting and a daily job).

## 11. HackRift themes

- **Planet:** less food thrown away and burned.
- **Trust:** private accounts, no stored photos, safety checks, and honest limits on what the AI can do.
- **Resilience:** helps a household stretch its grocery money.
- **Potential:** a clear list of what comes next.
- **Community:** sharing extra food with neighbours and community fridges is on our next list.
