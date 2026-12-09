# How MakanFirst meets the HackRift scoring

*For the judges. Each row says what we built and where you can check it. Test results were measured on 9 to 10 Dec 2026 and are in [EVIDENCE.md](../EVIDENCE.md).*

## Try it in 60 seconds

1. Open [makanfirst.vercel.app](https://makanfirst.vercel.app) on a phone or laptop. No sign-up.
2. Go to **Me** and tap **Load demo kitchen**. Every screen now has food in it.
3. **Home:** see Use First, This Week and Later, and the three savings cards. Tap **Finished** on a food.
4. **Cook:** the soonest food is already ticked. Tap **Get recipes**, then tap a recipe.
5. **Snap** (the green + button): photograph real food, check the list, and confirm. This uses the free AI plan, so if it says the daily limit is used up, steps 1 to 4 still work.
6. **Me:** turn on **Daily reminder** to see a real morning message. On iPhone, first add the app to the Home Screen.

## What HackRift asks for

| Ask | Our answer |
|---|---|
| A real problem | Food waste in Singapore homes, with our survey of 14 households. See [PRD.md](PRD.md) |
| Meaningful AI | Gemini reads photos and date labels and writes diet-aware recipes. The app, not the AI, decides dates and safety |
| A working prototype | Live at makanfirst.vercel.app on iPhone and Android |
| Evidence | [EVIDENCE.md](../EVIDENCE.md): safety, privacy, limits and behaviour tests |

## The five scoring criteria

| Criterion | Weight | What we show | Where to check |
|---|---|---|---|
| **Problem & Impact** | 25% | A real, measured problem: 11 of 14 surveyed households throw food away a few times a month. A tool that gives each user their own number (S$ saved, kg rescued, % of food used). Fits the Planet theme. An expected-impact what-if table with every assumption written out. We are honest that waste reduction in real homes is not measured yet, and we say how we will test it | [PRD.md](PRD.md) sections 1, 3, 7 and 8; the savings cards on Home |
| **Prototype & Tech** | 25% | A complete, live app, not a mock-up: photo to list to reminders to recipes. Gemini for photos, labels and recipes. Private database with a separate account per phone. Daily reminders to the phone. 69 automated tests, 23 of 23 AI safety questions, 14 of 14 limit checks, privacy checks between users, and no keys in the code or the website | [EVIDENCE.md](../EVIDENCE.md); [README.md](../README.md) to run it yourself; `src/lib` for the logic; [PRD.md](PRD.md) section 10 for what we built and what we used |
| **Solution & Innovation** | 20% | AI reads, plain code decides: dates cannot be invented. An unclear date (1 Feb or 2 Jan?) makes the app ask. Over-ripe food gets a shorter date. Opened packs, thawed food and duplicates are handled. Recipes follow Halal, vegetarian and other diets, and the server rechecks every dish. Plain-word tags that a child can read | [PRD.md](PRD.md) sections 4 and 5; `BUILD_PLAN.md` section 4.4 (edge cases) |
| **Feasibility & Future** | 15% | Runs today on free plans, with per-phone limits, a backup AI model and clear messages when a limit is hit. Photos are not stored. Setup is written down and repeatable. A clear next list: receipt import, family sharing, email login, more languages. The first cost at scale is a paid AI plan | [PRD.md](PRD.md) sections 6 and 9; [README.md](../README.md) |
| **Demo & Pitch** | 15% | The demo video and the pitch deck from the team. And the live app itself, which you can try in 60 seconds (above) | Devpost submission |

## Original work, and what we used

The app, its AI checks, the date logic, the database rules, the reminders and the tests were built by our team during the event. The repo history is public (first commit 8 Dec, nearly all code on 9 and 10 Dec). We used the Gemini API, Kiro Crew for AI-assisted coding, open-source libraries and the standard Next.js starter, all of which the brief welcomes. The full list is in [PRD.md](PRD.md) section 10, and the five themes (Planet, Trust, Resilience, Potential, Community) are in section 11.

## What we did not measure (and say so)

- How much waste the app prevents in real homes. We need real households over several weeks.
- How accurate the AI is across many photos. In an early test on one photo, it named about 7 of 9 foods correctly. That is why every scan ends on a check screen.
