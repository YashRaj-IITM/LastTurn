# Known limitations

24 December 2026, judge demo added on 26 December 2026. LastTurn is a prototype. **It does not decide whether a route is safe, accessible or fine to book.**

## What it models
- One doorway, one hallway, one right-angle turn, and at most one object. The doorway is assumed to start at the outer wall.
- A fixed family of maneuvers. "No path found among tested maneuvers" does not mean the turn is impossible.
- A flat outline of the chair. Not modeled: steps, sills, slopes, floor surface, door swing, handles, hand room, transfers, or how a person drives.
- It needs 0.5 cm of total spare width, so an exact fit finds no path.
- No real wheelchair or building was measured to check the model.

## Reported hazards
- A step, sill or slope keeps a modeled path **unresolved**. The app suggests what to ask, but cannot use the answer.
- If no path is found between the walls either, the headline says that, and the hazard is shown below it.
- The app relies on the traveler's three answers. A wrong "none" can lead to a modeled path.
- The automatic word check missed 10 of 12 hazard sentences written to test it. It is only a help.

## Reading messages
- The AI can miss or misread a measurement. The traveler must confirm each reading against the host's sentence.
- 4 of 10 weakly worded measurements written as a test were read as firm, such as "99.5 cm, though the tape was loose".
- There is no independent accuracy figure for this version. Version 1.1.0 (`lastturn-model-5`) changed the evidence rules after the evaluated version was frozen, and has not been evaluated.
- Until version 1.0.0, a hallway width sent as a reply could also become the width of the passage after the turn. Now a reply that says "hallway" without saying "after the turn" stays open. A host who calls the far passage "the hallway" must be asked again, or you enter the number yourself.
- The same words sent again count once. The page marks them.
- Tested mainly with English messages in cm, m, mm and inches.

## Chair sizes
- The app starts with an example chair, 66 × 110 cm, axle 25 cm from the back. A warning stays beside the result and in the note until all three sizes are entered or confirmed.
- The axle distance matters a lot and is easy to measure wrongly.

## Public static version
- It cannot read new messages. It has three recorded examples and manual entry.
- The recorded examples are saved Gemini answers. The route check is calculated in the browser.
- Numbers typed as "what if" are marked "Entered by the traveler". The app has no separate label for hypothetical values.
- Reloading the page clears the check. Save the note first.

## Judge demo with live Gemini
- For invited adult reviewers with an access code, until a set date. A code can be passed on. The limits are shared by everyone: 6 messages a minute, 40 a day, 200 in all.
- Not available in the EEA, Switzerland and the UK, because it uses the free Gemini service, nor where Google does not offer Gemini or the country is unknown. The country is estimated from the connection, and a VPN can hide it.
- The age and the "fictional text" statements are the reviewer's own word. The check for email addresses and phone numbers misses names and addresses.
- Google may use the text sent, and people may read it.
- Google's terms say "not for consumer use" and do not mention invited reviews. That an evaluation like this is allowed is our reading, not Google's statement.
- After a correction by the host ("sorry, 102 cm"), the hallway stayed unknown in one test. The traveler must then enter it.

## The suggested question
- It is chosen by trying evenly spread answers, which is an assumption and not a probability.
- The studies used synthetic cases only. They do not show that anyone saves time.
- The second study counts replies until the geometric solver is decided. With a width missing, the app can still be unresolved then and need more replies.

## Not tested
- With wheelchair users or hosts.
- With a screen reader, such as VoiceOver.
- In the Safari app, in Firefox, or on real phones. The engine Safari uses was tested inside a small Mac program.
- Automated accessibility rules pass, but this is not a WCAG conformance claim. On wide screens, the keyboard order reaches the right column before the plan on the left.
