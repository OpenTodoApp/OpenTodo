# Proposal

## Why

The habits line at the top of Today looks unfinished (GitHub issue #2396). It's the word "Habits" followed by small 16 px rings and titles in one run of text. Nothing marks it out as a section, kept and not kept differ only by a small dot, and it leaves out the measure that the `habits` spec asks it to show ("5 of 7"). An amount habit shows an empty ring until its goal is met, and the tiny version looks the same as a fully kept day, although the Habits screen's marks already draw both. On a 390 px phone it shows two habits and "+5". The owner asked for a section that looks nice, modern and finished, without much more in it.

## What Changes

- **A card per habit.** Each habit due today or earlier becomes a small flat card in its hue. All cards share one row on an even grid, six on a laptop. What doesn't fit folds into a narrow "+N" link that opens Habits, as before.
- **The Habits screen's day mark.** The card's check is the same mark as on the Habits board: an empty ring in the habit's hue, filled with a check when kept, half filled for the tiny version, filled by its share for an amount habit. A kept card takes a soft tint of its hue.
- **The measure.** On a wide list a card shows the title and the measure under it ("5 of last 7", "Back on track", "3 of 8 glasses"). On a narrow list (a phone, a list beside the docked panel) the cards stack the mark above the title, so three habits and "+N" fit on a 390 px phone. Screen readers still get the measure there.
- **The whole card opens the habit.** The mark checks in, and pressing it again takes the check-in back. The rest of the card opens the habit's page. An amount habit's mark adds a step and is named for it ("Add one to Water", "Add 2 glasses to Water").

Unchanged: which habits are listed, their order, the "Habits" link, one Undo, the "How did it go?" line, habits left out of Today's rows and of the Today limit, and the strip while Habits is off or not decided.

Out of scope: a long press or menu for the tiny version and Skip on the card (they stay on the Habits screen and the habit's page), streak dots or a thread on the card, reordering, and the page header and task rows around the strip.

Advances the ROADMAP item "Habits area" (a calm place for habits that is easy to keep).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `habits`: "Habits strip in Today" becomes a row of cards with the day mark and the measure.

## Impact

- `web/src/app/habits/TodayStrip.tsx` (desktop and the phone UI render it), its tests in `habitsScreen.test.tsx`, the `Screens/Habits/TodayStrip` story and its baselines, `docs/habits.md`.
- No data change, no new op field, no new dependency, and two new messages (the amount mark's name, an ICU plural shared with the Habits screen's button).
