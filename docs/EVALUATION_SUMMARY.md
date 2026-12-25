# Evaluation summary

All cases are synthetic. No wheelchair user or host has tested LastTurn.

## Historical results
Made before version 1.1.0. They concern the route search and the choice of question. Version 1.1.0 did not change either.

| Study | Result |
|---|---|
| Separate collision checker | 5,744 returned paths in one run, none touched a wall or object. The number changes with the computer |
| Study 1: 144 scenarios from 18 layouts | LastTurn's ranking asked for 202 measurements, widest range first 222 |
| Study 2: 1,000 random cases | 1.39 replies against 1.79 when every range is stated. 1.69 against 1.83 when a width is missing |

Do not combine the two studies. Methods and limits: [question study](QUESTION_STUDY_REPRODUCTION.md).

## Reading messages
The evaluated version was frozen, and its messages and labels are private. **Version 1.1.0 (`lastturn-model-5`) has other evidence rules and has not been evaluated on labeled messages. No accuracy figure is claimed for it.**

## Regression tests of version 1.1.0, 26 December 2026
These show that known behavior still works. They are not an accuracy measurement.

| Tests | Result |
|---|---|
| Unit tests | 165 pass |
| Local server | 13 pass |
| Netlify function, with a stand-in for Google | 18 pass |
| Browser: usability 26, scenario 20, layout 49, regression 26, start page 35, live form 9, recorded examples 9, repeated messages 2 | All pass, 2 old live tests skipped |

**The error fixed in 1.1.0:** "The hallway is 100 cm wide.", sent again as a reply, also became the width of the passage after the turn. 25 new tests cover repeated messages and answers about another place. 11 of them fail on version 1.0.0.
