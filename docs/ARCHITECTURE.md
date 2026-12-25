# Architecture

LastTurn 1.1.0, evidence rules `lastturn-model-5`. The diagram is in the [README](../README.md#how-it-works).

| Step | What happens | Files |
|---|---|---|
| 1. Read | Gemini copies measurements and the exact words around them, as JSON. It never sees the chair sizes. The key stays on the server | `server/extract.ts`, `netlify/src/` |
| 2. Check | Code rejects a reading if its words or number are not in the message, converts units and marks weak wording. The host's words decide which part of the route a number belongs to, not the model's label alone | `src/core/evidence.ts`, `numbers.ts`, `safeguards.ts`, `hazards.ts` |
| 3. Review | The traveler confirms every reading beside the host's sentence and answers three hazard questions | `src/core/review.ts`, `src/ui/` |
| 4. State | One session holds everything the page shows. A result is shown only if it belongs to the current inputs | `src/core/session.ts` |
| 5. Search | A web worker tests a fixed family of maneuvers with the tightest and the widest values | `src/core/motion.ts`, `src/worker.ts` |
| 6. Ask | The measurement whose answer settles the most cases becomes the next question | `src/core/decide.ts` |

## Two ways to publish it
- **Static site:** recorded examples and manual entry. No server and no key.
- **Restricted judge demo:** the same page with two Netlify functions. Before any call to Google they check where the request came from, its size, the access code, the age and consent statements, the region, the message length, and whether it looks like it holds an email or phone number. Then they count it: 6 a minute, 40 a day, 200 in all. If the count cannot be saved, nothing is sent. See [LIVE_DEMO.md](../LIVE_DEMO.md).
