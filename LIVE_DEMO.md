# Restricted live demonstration on Netlify

Optional. The normal site stays static and needs none of this.

Live reading is **for invited adult reviewers with an access code**, not for the public. [Google's Gemini API terms](https://ai.google.dev/gemini-api/terms) (effective 23 March 2026, read 26 December 2026) limit it to adults, say it is "not for consumer use", allow it only in available regions, and allow only paid use for people in the EEA, Switzerland and the UK. This is our reading of the terms, not legal advice.

## What the function does
- Uses the same prompt, model call and answer checks as `server/extract.ts`. The browser then applies the same evidence rules, and the traveler confirms every reading.
- Checks, in order: request from this page, size, access code, age and reviewer confirmation, consent, region, message length, email or phone number, allowance. Only then is Google called.
- Counts a message before calling Google. If the count cannot be kept, nothing is sent. At most two calls to Google for each message, 32 seconds in total.
- Answers with an error if Gemini fails. It never makes up a reading. Recorded examples and manual entry keep working.
- Does not store or log the message, the code or the key.

## Settings (Netlify site settings, never in a file)
| Name | Value |
|---|---|
| `LASTTURN_LIVE_AI` | `on` |
| `LASTTURN_GEMINI_KEY` | a separate key for this demonstration |
| `LASTTURN_GEMINI_MODEL` | `gemini-3.5-flash-lite` |
| `LASTTURN_GEMINI_PLAN` | `free` or `paid`. It must be true: it decides the text in the form and the allowed regions. `public/privacy.html` describes `free`: change it before using `paid` |
| `LASTTURN_ACCESS_CODES` | one or more random codes of 16 characters or more, separated by commas |
| `LASTTURN_LIVE_UNTIL` | last day, such as `2027-01-15` (UTC) |
| `LASTTURN_MINUTE_LIMIT`, `LASTTURN_DAILY_LIMIT`, `LASTTURN_TOTAL_LIMIT` | optional: 6, 40 and 200 messages |

If any required setting is missing or wrong, live reading stays off.

## Check before a deploy
```sh
npm ci && npm run build && npm run build:functions && npm run test:netlify
STUB=1 node verify/netlify-local.ts    # http://localhost:5393, sends nothing, code: local-test-code-only-1
```

## Deploy
Use a **separate** Netlify project, never the one of the static site.
1. `npx netlify-cli login`, then `npx netlify-cli sites:create --name YOUR-NAME --disable-linking`. Note the project ID.
2. Add the settings above on netlify.com, under Project configuration, Environment variables, for Production and for Deploy Previews. A changed setting counts only after a new deploy.
3. Preview: `npx netlify-cli deploy --no-build --site PROJECT-ID`. Test it with the code, then send seven messages within one minute: the seventh must be refused.
4. Production: the same command with `--prod`.
5. New Netlify projects can be private, so only their owner can open them. Under General, Visitor access, Project visibility, set production to public and leave previews private. The access code stays in force.
6. `URL_=https://YOUR-NAME.netlify.app node verify/deployed.ts` checks the site as a visitor without a code.

**To stop live reading at once:** delete the key in Google AI Studio.

On Netlify's credit-based Free plan, all projects of an account share the monthly credits and are paused together when these run out. Each production deploy uses 15.
