# Proposal

## Why

Repeat rules are typed (`every 2nd tuesday`), and people in the December survey and on Discord find that hard: "Complex syntax for recurring tasks", "The UI should be enough to construct what is needed", "more in a kind of wizard style" (issue #2749, Factory OT-1355). The Repeat segment offers five presets and **Custom…**, which was only a text field. Most of the rules people asked for (every 1st and 10th, every 6 months on the last weekday, the third Thursday of a month) can already be stored; they could not be reached without knowing the words. The maintainer decided pickers in Custom…, designed first (OT-1459), and chose the sentence design (OT-1478).

## What Changes

- **Custom… is a sentence of words to tap.** "Every **month** on **days 1 and 10**, **forever**": How often (a number with days, weeks, months or years, and Count from when I complete it), the days (weekday circles; a grid of month days with Last day, or "the second Thursday" / a working day; for a year its date or an ordinal weekday of a month) and Ends (never, on a date, after a number of times). A tapped word opens its choices under the sentence.
- **The same stored rule.** Every choice writes the canonical rule typing it writes; nothing changes in storage, sync or the server. A combination the grammar cannot store (several month days every 2 months) is not written and says so.
- **Typing stays.** **Type a rule instead** shows the typed field; a stored rule the choices cannot show opens there.
- The words line above the presets is left out while the sentence shows, since the sentence is the rule in words.

Not **BREAKING**: no op field, route, variable or dependency.

Out of scope: rules the grammar cannot store yet (every N working days, "the last Monday to Saturday before 6 December", several month days every N months), a later change.

Roadmap: none (an enhancement of recurring tasks).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `recurring-tasks`: Custom… builds the rule with choices.

## Impact

`web/src/lib/repeatPick.ts` (choices ↔ rule), `web/src/app/task-detail/RepeatSentence.tsx`, `web/src/app/RecurrenceField.tsx`, `WhenControl.tsx`; messages in every catalogue; docs `recurring-and-reminders.md`, `repeat-rules.md`.
