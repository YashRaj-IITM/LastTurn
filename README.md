# LastTurn

**LastTurn helps wheelchair travelers find the one missing measurement to ask a host about before they book.**

**[Try the demo](https://lastturn.netlify.app/)** in your browser. No account or key is needed.

**[Judge demo with live Gemini](https://lastturn-review.netlify.app/):** for invited reviewers with an access code. It opens only while the owner has made it available for judging.

Current version: **1.1.0** (evidence rules `lastturn-model-5`).

It covers one situation: a doorway, a hallway and a right-angle turn in a rental. It does not say that a route is safe, accessible or fine to book.

![LastTurn asks for the passage after the turn, which the host never mentioned](docs/unknown-passage.png)

## The problem
A host writes: "The entrance has 84 cm clear. The hallway is 100 to 110 cm wide. The bedroom is just round the corner, no problem!" The passage after the turn is missing, and it can decide whether a chair gets round.

In December 2025, [NPR](https://www.npr.org/2025/12/24/nx-s1-5564041/disabilities-wheelchairs-travel-hotels-accommodations) interviewed 50 wheelchair users and surveyed more than 200 people who use mobility devices, or their relatives and caregivers. Travelers said accurate details about rooms are hard to find. Almost all said they avoid home-sharing sites. This was journalism, not a representative study.

LastTurn does not try to fix that with a verdict. It shows what is known, what is not, and what to ask next.

## Try the recorded example
1. Open [the demo](https://lastturn.netlify.app/), or run `npm start` (see [Install](#install)). No key is needed.
2. Choose **Try a sample: passage not mentioned**.
3. Compare the two marked readings with the host's words and tick them.
4. Answer the three questions about steps, objects and other hazards. In this example, choose "None assumed for this example only". The host is fictional, so nobody checked this route.
5. The result is **Unresolved**, and the app asks for the passage after the turn.
6. Choose **Use the example reply** (88 cm) and confirm the hallway and the passage again: "passage" can mean either side of the turn, so a new message reopens both. Result: **No path found among tested maneuvers.**
7. For comparison, choose **Start over**, repeat steps 2 to 4 and type a hypothetical 120 cm. Result: **Modeled path found.**

All of this uses an example chair, 66 × 110 cm with the axle 25 cm from the back. The app says so until you enter your own sizes.

## Static demo and live version

| | [Static demo](https://lastturn.netlify.app/) | [Judge demo](https://lastturn-review.netlify.app/) | Live version on your computer |
|---|---|---|---|
| Recorded examples | Yes | Yes | Yes |
| Typing measurements, fresh route calculation, evidence note | Yes | Yes | Yes |
| Reading a new message with Gemini | No | Yes, with an access code | Yes, with your own key |
| Server and key | None | Netlify function; the key stays in the server's settings | Local server; the key stays in `.env` |

The judge demo is a separate site for invited adult reviewers. Its access code is never published. It has fixed limits and an end date: see [LIVE_DEMO.md](LIVE_DEMO.md).

The static demo still runs version 1.0.0. The error fixed in 1.1.0 needs a repeated new message, which the static demo cannot read.

Recorded examples are real `gemini-3.5-flash-lite` answers, saved on 24 December 2026 and marked "Recorded example, not live AI". Only the reading is recorded. The route is always calculated in the browser.

## How it works

```mermaid
flowchart TD
  M["Host's message"] -->|"live, with consent"| S["Server or Netlify function<br/>holds the key"]
  S --> G["Gemini<br/>copies measurements and exact words"]
  G --> C["Checks in code<br/>quotes, numbers, units, weak wording"]
  R["Recorded Gemini answer"] --> C
  C --> V["Traveler's review<br/>confirms every reading"]
  T["Measurements typed by hand"] --> D
  V --> D["Session<br/>one source for the whole page"]
  H["Three hazard questions<br/>steps, objects, other"] --> D
  Z["Chair sizes"] --> D
  D --> W["Route search in the browser<br/>tightest and widest measurements"]
  W --> O["Result, plan, evidence note"]
  W --> Q["Next question to ask the host"]
  Q -.->|"host's reply"| M
```

| Part | Files |
|---|---|
| Gemini call and prompt | `server/extract.ts` |
| Local server and its limits | `server/index.ts` |
| Judge demo: access code, region, limits | `netlify/src/` |
| Checks on each reading | `src/core/evidence.ts`, `numbers.ts`, `safeguards.ts`, `hazards.ts` |
| Review and state | `src/core/review.ts`, `session.ts` |
| Route search | `src/core/motion.ts` |
| Result and question ranking | `src/core/decide.ts` |
| Interface | `src/App.tsx`, `src/Plan.tsx`, `src/ui/` |

More detail: [architecture](docs/ARCHITECTURE.md).

**The route search** moves the chair's outline along a fixed family of maneuvers: straight in, a turn with one of eight radii, at most one straight move part-way, straight out. Walls are checked along the whole path.

**The next question** comes from trying seven evenly spaced answers for each open measurement. The question that settles the most of them is suggested.

### The Gemini part
- Gemini only copies measurements, as JSON in a fixed format, each with the exact words from the message. It never sees the chair sizes and never decides a result.
- The code rejects a reading if its words or number are not in the message, and marks weak wording such as "about".
- The traveler confirms each reading beside the host's full sentence.
- A message that mentions no step is never taken to mean there is none.
- If Gemini fails, the text stays in the box and the traveler can type the numbers.

## Install
You need [Node.js](https://nodejs.org) 24 or later. In the project folder:

```sh
npm ci
npm run build
npm start          # http://localhost:5199, live AI off
```

**With live Gemini:** copy `.env.example` to `.env`, set `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-3.5-flash-lite`, then run `npm run dev`. Never commit `.env`. It is already ignored by Git.

**Static site:** `npm run build:static` writes a `dist/` that offers the recorded examples and manual entry only, and never looks for a live service. Upload it to any static host.

**Restricted live demonstration on Netlify:** optional, for invited reviewers with an access code. See [LIVE_DEMO.md](LIVE_DEMO.md).

**Public live server:** possible, but off by default. It needs a key, `LASTTURN_LIVE_AI=on` and `HOST=0.0.0.0`, and stops at `LASTTURN_DAILY_LIMIT` messages a day (default 100). Each message can cause up to three Gemini requests. Read the [Gemini API terms](https://ai.google.dev/gemini-api/terms) first. They include rules on age, region and consumer use.

## Tests

| Command | What it checks |
|---|---|
| `npm test` | 165 tests of numbers, evidence rules, repeated messages, geometry and session state |
| `npm run test:server` | Broken requests, limits and key safety. Run `npm run build` first. Sends nothing to Google |
| `npm run test:browser` | Warnings, hazards, focus, names, phone layouts. Needs `npm start` running, and Google Chrome or `CHROMIUM=/path/to/browser` |
| `npm run test:example` | The recorded examples: "none" reads as an assumption on the page and in the note, and a reply reopens both widths. Same needs as `test:browser` |
| `npm run test:netlify` | The restricted live function: codes, limits, regions, failures, secrets. Run `npm run build:functions` first. Sends nothing to Google |
| `node verify/browser-start.ts` | The start page with and without live reading. Its first lines say how to run it |
| `URL_=https://your-site.netlify.app node verify/deployed.ts` | A deployed judge demo, as a visitor without a code. Run `npm run build` first. Sends nothing to Google |
| `URL_=http://localhost:5199/ node verify/browser-repeat.ts` | One message sent eight times, and the whole demonstration with mixed units. Same needs as `test:browser` |
| `verify/limit-check.js` | The message limit of a deployed judge demo. Paste it into the browser's console. Its first lines say how |
| `npm run test:geometry` | A separate collision check of the route search. Takes several minutes |

## How it was evaluated
The studies below are historical results. The tests above are regression tests of the current version. The difference is explained in the [evaluation summary](docs/EVALUATION_SUMMARY.md).

Everything below uses **synthetic cases written or generated for this project**. No real listings, hosts or travelers were involved.

**Geometry.** A second collision checker, written without sharing collision code, tested the search. In one run on the development computer it checked 5,744 returned paths, and none touched a wall or an object. An independent reviewer's run checked 2,457, also with no collision. The test runs for a fixed time, so **the number of paths changes with the computer and its load**. The result to look for is `HIT_A_SOLID: 0`. This shows that the code is consistent with its own model, not that a real chair makes the turn.

**Reading messages.** Invented messages with labels were used to find and fix errors. The evaluated version was then frozen. Those messages and labels are not in this repository, nor is the one unit-test file that needs them. **There is no independent accuracy figure for this version, and none is claimed.** Version 1.1.0 (`lastturn-model-5`) later changed how replies and repeated messages are read, so nothing measured on the frozen version describes it. The route search did not change.

**Choosing the question.** Two separate studies counted how many measurements a strategy asks for before a case is settled.

*Study 1: 144 scenarios built from 18 starting layouts, so they are not 144 independent cases.*

| Strategy | Measurements asked for | Settled by one reply |
|---|---:|---:|
| **LastTurn's ranking** | **202** | 92 of 144 |
| Widest range first | 222 | 80 of 144 |
| Best fixed order, chosen afterwards | 228 | 88 of 144 |

That is 9% fewer than asking about the widest range first. By layout, the ranking was better in 6, equal in 12 and worse in none. By single scenario, it was worse in 6. A checklist that asks for all three widths at once needs more measurements, but only one message.

This is the main comparison. Every range in it is stated, so no result rests on an assumed limit.

*Study 2: 1,000 random starting cases. Its numbers must not be combined with study 1.* It counts replies until the **geometric solver** stops being undecided, under synthetic assumptions. With evenly spread true widths, the averages were:

| Cases | Ranking | Widest first |
|---|---:|---:|
| 500 with every range stated | 1.39 | 1.79 |
| 500 with at least one width missing | 1.69 | 1.83 |

**The second row is not the number of replies a traveler needs.** For a width nobody mentioned, the app tests assumed limits. It shows no confirmed result while the outcome still depends on them, so it can need more replies than the solver. It also waits for the traveler's review and hazard answers.

The original script for study 1 was written by ChatGPT. It is kept unchanged in `experiments/original/`. Neither study shows that anyone saves time. Methods, fairness and all results: [question study](docs/QUESTION_STUDY_REPRODUCTION.md).

```sh
npm run study:original     # study 1 as first written, compared with its recorded output
npm run study:comparison   # study 1 rebuilt with separate code and more baselines
npm run study:random       # study 2, one to two minutes
npm run study:door         # door check, below
```

**A wide enough door is not enough.** In study 1's 20 synthetic layouts, 132 undecided case and reply pairs had an entrance wider than the chair. In 80 of them the search found no path. Some layouts share dimensions: without repeats it is 64 of 104. These layouts were chosen by hand, so this says nothing about how often it happens in real homes, and "no path" means no tested maneuver worked. `python3 experiments/door-check.py experiments/results/door-check.csv` counts the rows again without the project's code.

## Limitations and known failures
- **One template only:** one doorway, one right-angle turn, at most one object, a flat outline of the chair.
- **"No path found" is not "impossible".** Other maneuvers were not tested.
- **Steps, sills and slopes are not modeled.** They keep a modeled path unresolved.
- **No wheelchair user or host has tested it**, nor has a screen reader, a real phone, Firefox or the Safari app.

Examples that went wrong in tests written to break it:

| Message | What happened |
|---|---|
| "The floor drops by 4 cm after the door" | The automatic hazard check missed it. It missed 10 of 12 such sentences. The three hazard questions are the main protection |
| "There is an aquarium in the hallway" | Also missed |
| "Exit is 99.5 cm, though the tape was loose" | Read as a firm measurement, like 4 of 10 weak statements. The traveler sees the full sentence before confirming |

A wrong "None" from the traveler can lead to a modeled path. The full list is in [known limitations](docs/FINAL_KNOWN_LIMITATIONS.md).

## Privacy and outside services
- **Static demo:** messages and measurements stay in the browser. The app has no account, cookies, analytics or storage. Reloading clears everything. The hosting company may keep ordinary access logs.
- **Live version:** after the traveler ticks the consent box, the message text goes to Google's Gemini API. Chair sizes are not sent. On the free tier, Google may use the text and answers to improve its products, and human reviewers may read them. Use invented or anonymous text.
- **Judge demo:** the text goes through Netlify to Google's free Gemini service. LastTurn does not store or log it. Only fictional text without personal information is allowed. Full details: [privacy policy](public/privacy.html).
- The server refuses text that looks like it contains an email address or phone number. This is a simple check and misses names and addresses.
- Nothing is ever sent to a host.
- The app uses React and Zod, and the judge demo's function also uses Netlify Blobs for its counter. The page loads no outside fonts, scripts or images.

## Use of AI in development
LastTurn was built by Yash Raj for SLAY HACKS 2026 with heavy use of AI tools:
- **ChatGPT (OpenAI):** project coordination, critical technical review, experimental design and the original question-comparison script.
- **Claude Code (Anthropic):** most of the code, tests and documentation, including this README, plus the rebuilt comparison and the second study.
- **Gemini (Google):** prior-art investigation, synthetic evaluation material and usability review. In the app, `gemini-3.5-flash-lite` reads host messages, live or as saved answers. It does not calculate routes or choose the question.
- **Google Antigravity:** exploration of the visual design.

AI reviews and automated tests are not a substitute for testing with wheelchair users, which has not been done.

## Prior work
LastTurn did not invent motion planning for wheelchairs or AI for accessibility checks.
- C. S. Han, K. H. Law, J.-C. Latombe, J. C. Kunz. "A performance-based approach to wheelchair accessible route analysis." *Advanced Engineering Informatics* 16(1), 53–71, 2002. [doi:10.1016/S1474-0346(01)00003-9](https://doi.org/10.1016/S1474-0346(01)00003-9). Uses motion planning to judge whether a facility has a usable route.
- X. Su, H. Zhang, K. Cheng, J. Lee, Q. Liu, W. Olson, J. E. Froehlich. "RASSAR: Room Accessibility and Safety Scanning in Augmented Reality." CHI 2024. [arXiv:2404.07479](https://arxiv.org/abs/2404.07479). Finds indoor access problems by scanning a room with a phone.
- W. Huang, X. Su, J. E. Froehlich, Y. Zhang. "Accessibility Scout: Personalized Accessibility Scans of Built Environments." UIST 2025. [arXiv:2507.23190](https://arxiv.org/abs/2507.23190). Uses a language model to flag concerns in photos for one person's needs.

These need a building model, a scan or photos. LastTurn starts from a host's message and focuses on the next question to ask.

## License
[MIT](LICENSE), Copyright (c) 2026 Yash Raj, for the original contributions. Other software keeps its own license and copyright: see [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).
