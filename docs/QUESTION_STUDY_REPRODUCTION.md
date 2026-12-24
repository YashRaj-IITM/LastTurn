# Question study: reproduction and second study

24 December 2026. **The original experiment was reproduced exactly.** In that experiment LastTurn's ranking asked for 202 measurements, against 222 for asking about the widest range first. This is the main public comparison. A second study measures only when the geometric solver is decided, **not when a traveler gets a confirmed result**. Everything here is synthetic: no real listings, hosts or travelers.

The two studies are reported separately. Their numbers must not be added or averaged.

## 1. The original experiment, rerun
ChatGPT wrote the original script. Claude Code wrote the rebuilt comparison and the second study. The original files were not changed. A temporary copy of `compare.mjs` was run from the project root, twice with Node 26 and once with Node 24, then removed. All three outputs match `run.txt`. The solver and ranking are the ones the app uses. To repeat it in the source package: `npm run study:original`.

144 scenarios. Average replies are calculated from the totals.

| Strategy | Measurements asked for | Average | Settled by one reply |
|---|---:|---:|---:|
| **LastTurn's ranking** | **202** | **1.40** | **92 of 144** |
| Widest range first | 222 | 1.54 | 80 of 144 |
| Fixed order: entrance, hallway, passage | 356 | 2.47 | 28 of 144 |
| Ask for all three at once | 432 | 3.00 | One exchange settles all, by design |

The same scenarios were also rebuilt with separate code (`npm run study:comparison`). It gave the same totals and kept every scenario, which allowed these extra checks:

| Check | Result |
|---|---|
| Scenario by scenario, ranking against widest first | Fewer in 24, more in 6, equal in 114 |
| By starting layout | Fewer in 6 layouts, more in 0, equal in 12 |
| Average saving against widest first | 0.14 replies per scenario (95% interval 0.06 to 0.24, resampling the 18 layouts) |
| **Best of all six fixed orders** (passage, hallway, entrance) | **228 measurements, 88 of 144 by one reply** |
| Least possible, knowing the true widths beforehand | 192 measurements, 102 of 144 |

### Is it a fair comparison?
- **Asking entrance first is a weak baseline.** The passage after the turn decides most of these cases, and that order asks about it last. The 356 makes the ranking look better than it should. Quote 222 or 228 beside 202.
- **144 is not 144 independent cases.** They are 18 layouts with eight hidden answers each. The interval above allows for this.
- **Cases already settled were left out:** 2 of 20 valid layouts. Four more had an entrance range that could exceed the hallway. This suits a study of questions, but says nothing about how often a question is needed.
- **The hidden answers suit the ranking.** They sit at one quarter and three quarters of each range. The ranking also assumes evenly spread answers.
- **The ranking may use the solver. The baselines may not.** That is the idea being tested, but it means the study shows fewer measurements, not better predictions.
- **Asking everything at once needs only one message.** So the study does not show faster communication.

"0 disagreements with the full solver" only shows that the solver agrees with itself.

## 2. The second study, corrected
1,000 random starting cases, 500 in each of two groups, four seeds. Each case was tried with three kinds of true widths. To repeat it: `npm run study:random`.

**Correction.** For widths nobody mentioned, the first version of this study tested 60 to 140 cm. The app tests 60 to 120 cm for the entrance and 70 to 150 cm for the others. This was fixed and the study was rerun. The "Ranges stated" results were not affected. The "A width missing" results changed: with evenly spread widths, the ranking went from 1.65 to 1.69 and widest first from 1.82 to 1.83.

### What it measures
**Replies until the geometric solver is decided, under synthetic assumptions.** Each case stops when `m.check(cur).verdict` is no longer `unresolved`. The app asks for more: `supported()` must also accept the evidence, and the traveler must confirm the readings and answer the hazard questions.

This matters when a width is missing, because the solver then works with assumed limits. An independent reviewer found this example, and it was reproduced here:

| Input | Value |
|---|---|
| Chair | 66 × 110 cm, axle 25 cm |
| Entrance | 80–88 cm |
| Hallway before the turn | Missing, tested at 70–150 cm |
| Passage after the turn | Missing at first, then confirmed as 78 cm |
| Solver | `none`, so the study stops counting |
| `supported()` | `false` |
| Headline by the app's logic | "Unresolved: no path within the assumed limits" |

The real hallway could be wider than 150 cm, so the app still asks.

- **"Ranges stated" cases are not affected.** Every end state in those cases passes `supported()`. The same holds for the 144 scenarios, where every range is stated.
- **"A width missing" cases are affected, and not equally.** With evenly spread widths, the end state failed `supported()` in 95 of 500 cases for the ranking and 54 of 500 for widest first. These figures come from a separate one-off count and are not in the recorded results. The study therefore counts too few replies more often for the ranking, and **its advantage in this group may be overstated**.

**These results do not show how many replies a traveler needs for a confirmed result when a width is missing.** The study and its recorded numbers are kept as they were.

Average replies until the solver is decided:

| Group (500 cases each) | True widths | Ranking | Widest first | Best fixed order | Entrance, hallway, passage | Least possible |
|---|---|---:|---:|---:|---:|---:|
| Ranges stated | evenly spread | **1.39** | 1.79 | 1.73 | 2.28 | 1.31 |
| Ranges stated | mostly narrower | **1.32** | 1.71 | 1.70 | 2.14 | 1.25 |
| Ranges stated | mostly wider | **1.47** | 1.87 | 1.81 | 2.34 | 1.43 |
| A width missing | evenly spread | **1.69** | 1.83 | 2.06 | 2.33 | 1.54 |
| A width missing | mostly narrower | **1.46** | 1.68 | 1.81 | 2.09 | 1.32 |
| A width missing | mostly wider | **1.88** | 2.01 | 2.27 | 2.59 | 1.85 |

With evenly spread widths, the saving against widest first is 0.40 replies when ranges are stated (95% interval 0.34 to 0.46), and 0.14 when a width is missing (0.09 to 0.19). With a width missing, the ranking needed fewer replies in 93 cases, more in 33, and the same in 374.

## 3. Side by side

| | Original | Second study |
|---|---|---|
| Cases | 144 scenarios from 18 layouts | 1,000 separate starting cases |
| Chairs | 2, axle always 25 cm | 3, axle 25, 30 or 35 cm |
| Ranges | Fixed list, 10 to 30 cm wide | Random, 4 to 36 cm wide, or missing |
| Hidden answers | Quarter points | Random: even, narrower, wider |
| Counting stops when | The solver is decided. All ranges are stated, so `supported()` agrees | The solver is decided. With a width missing, the app may still be unresolved |
| Fewer measurements than widest first | 9% | 22% with stated ranges, 8% with a width missing (even widths, solver only) |

**They agree** on the direction, and that the usual walking order is poor.

**They disagree on size.** The advantage is much larger in the stated-range group. The cases differ in chairs, ranges and hidden answers, and these causes were not separated. Quote the original study: 202 against 222, or 9% fewer.

## 4. Not tested in either study
- Hosts who answer wrongly, vaguely, partly or not at all.
- Objects, steps, sills or slopes.
- The AI reading and the traveler's review.
- How many replies a confirmed result in the app takes when a width is missing.
- Time, or whether a real chair can make the turn.

## 5. Wording you can use
> In 144 synthetic scenarios built from 18 layouts, LastTurn's ranking asked for 202 measurements. Asking about the widest range first needed 222.

Do not quote the "A width missing" averages as replies a traveler needs. Do not say the ranking saves time or messages, that it is optimal, or that it was tested with hosts or travelers.

Results without the single cases: `experiments/results/` in the source package.
