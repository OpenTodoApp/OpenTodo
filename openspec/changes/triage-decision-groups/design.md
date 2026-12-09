# Design

## Context

`TriageView.tsx` builds the decisions as one list (today `t`, schedule `s`, move `m`, delegate `a`, labels `l`, someday `y`, complete `c`, trash `Delete`, skip `j`, back `k`) and `TriageBar.tsx` draws them. From 768 px it is one `flex flex-wrap gap-2` toolbar of `Button size="sm"` with a `Kbd` each, Today primary, Open last as a ghost button. Below 768 px the open change `phone-triage` draws `PhoneBar`: Today, Schedule, Move, Complete and More, then Back and Skip. The card (`Card` in `TriageView.tsx`) shows an editable title, then the date, labels and reminders when set, then the notes through `Markdown`. It does not show subtasks.

## Goals / Non-Goals

**Goals:** one reading of the decisions at both widths; the destructive choice and the non-decisions apart from the answers; enough of the task on the card to decide.

**Non-goals:** new decisions, new keys, a different primary decision, editing subtasks on the card.

## Decisions

**D1. Groups by the question they answer.** When (Today, Schedule, Someday) answers "when do I do it", Where (Move, Labels, Delegate) "where does it belong or who does it", Done (Complete, Trash) "is it over". Back, Skip and Open walk the queue and decide nothing, so they sit at the end of the row, apart, as the phone puts Back and Skip on their own row (phone-triage D1). Someday moves next to Schedule, its kin; today it is between Labels and Complete. Trash is last of the decisions, next to Complete, and is followed by the gap to the walk. The phone's first row is the first item of each group plus Move. The two widths therefore lead with the same four answers, and the rest follow their group.

Alternatives considered:
- Keep one row and only move Someday and Trash: removes the two odd neighbours but still gives no structure to eleven buttons.
- Visible group labels ("When", "Where", "Done") above the groups: a second row of chrome for words the buttons already say. The names are given to assistive technology only.
- The phone's More menu at every width: hides Delegate, Labels, Someday and Trash behind a click on a screen built for keys and speed.

**D2. One list, a group per decision.** Each decision in `TriageView.tsx` gets `group: 'when' | 'where' | 'done' | 'walk'`, and `TriageBar` renders from 768 px one `role="group"` per value with `aria-label`, separated by `gap-x-6` against `gap-2` inside a group, with `flex-wrap` on the outer row and `nowrap` inside a group. The walk group comes last and starts at the row's edge like the others when it wraps. (Planned first: a 1 px hairline before each group and the walk pushed to the end with `ms-auto`. With every button carrying its key the row wraps at every desktop width, so a hairline showed on some boundaries and not others, and the walk floated alone at the end of a second line; the independent review of task 3.3 found both, and the gap alone reads the same at every width.) The phone bar reads the same list and ignores `group`, so there is still one path to every write (phone-triage D6).

**D3. The card's subtasks.** Under the notes, a list of the open subtasks from the local rows already loaded for the task (`useSubtasks`), each a line with a faint open circle that is not a control (`aria-hidden`), at most five, then "and N more" (a plural string). It is plain text in the card's labelled region, so the live region's announcement ("4 of 17: Call the plumber") is unchanged and the subtasks are read on demand.

**D4. Data model, budget, size.** No op field, no route, no server change, nothing written. No dependency: image size and memory unchanged; the code stays in the triage's lazy chunk (`scripts/bundle-budget.mjs`). Interface budget: the screen keeps one row of chrome (the header); the decision row is the screen's content, as today; no task property is added (subtasks are content, not a property); one scroll region; no new shortcut.

## Risks / Trade-offs

- **People who learnt the positions look for Someday in its old place.** → The keys are unchanged, and keyboard users are most of this screen's users; the buttons keep their names.
- **Groups wrap earlier than single buttons.** → At 768 px the row takes two lines by group, which is still fewer lines than today's three on a phone. The wrapping scenario checks German.
- **Five subtasks push the decisions down on a long task.** → At most five lines plus one; the card already scrolls above the row at small heights.

## Migration Plan

One pull request. No data migration. Reverting is reverting the commits.
