# Design

## Context

`TodayStrip` renders Today's habits on the desktop list and in the phone UI's Today (`PhoneList` imports it). It measured every chip's `offsetTop` to fold what wrapped onto a second line into "+N". The Habits screen already has a mark per day state (`DayMark`, habits-complete D1, habits-board D2) and a measure text (`measureText`).

## Decisions

### D1. A flat card per habit, with the Habits screen's day mark

Each habit is a card with the border of a container (`border-default`), on the content surface (`bg-surface`, `bg-raised` in dark so it separates by lightness, like the phone's cards). The mark's ring on the raised card is a dark-only pair in `pairs.ts`: a pair may now name the `mode` it applies to (`pairsFor`), measured by `contrast.test.ts` and the theme engine's `checkTheme`. Light themes don't draw `raised` there, and two light themes measure it below 3:1. The check is a button around `DayMark` at its large size (32 px, 44 px touch target, now with a 16 px check, the Habits board's too): due is an empty ring in the hue, kept is filled with a check, the tiny version is half filled, and an amount habit fills by today's share of its goal. A kept card drops its border and takes the section tint (`.ui-group-tint`, whose text, muted and faint pairs are already checked in every theme). The filled mark keeps a 2 px ring of the surface around it, so its edge sits on the surface (`hue-solid` on `surface`, a checked pair) and not on the tint, which measures 2.95:1 in two third-party light themes. The title's button stretches over the card with a pseudo element, so the whole card opens the habit, and the mark sits above it. The card shows its focus ring when the title has focus.

Rejected: a new, lighter `hue-kept` tint. It needs a mix ratio in the theme engine's reference and in its derivation, and that's more than a card is worth. Also rejected: no tint at all. The filled mark alone works, but at a glance a done card and a not-done card look too alike. Rejected as well: the Habits row's `CheckButton`. It brings the thread, the menu and the long press into the first load, and it can't draw the tiny version or an amount's share.

### D2. One row on an even grid, folded to "+N"

`stripGrid(width, rem, count)` works in rem, so larger text gives fewer cards. A card is at least 8.5 rem wide, with a 0.5 rem gap. When every habit fits, the row has as many columns as fit, so two habits don't stretch across the list. When they don't all fit, the habits leave 2.75 rem for a narrow "+N" link at the end (`auto` column) that opens Habits. At least one habit always shows beside it, even at one column. On a laptop (a 950 px list) six cards show, so seven habits show as six and "+1". A 358 px phone list shows three stacked cards and "+N". The width and the root font size are read in the `ResizeObserver` callback, before paint, not on every render. Without an observer (tests) every card is drawn.

The measure shows its span: "4 of last 7" for a plain habit (the habit page's wording), and "2 of 3 this week", "3 of 8 glasses" or "Back on track" as on the Habits screen. While any card in the row has a measure, a card without one keeps an empty line, so the titles line up.

Rejected: a full-size "+N" card. It looked like an empty habit. Also rejected: horizontal scrolling. It hides habits behind a gesture with no affordance and adds a scroll region. Also rejected: wrapping onto two rows. The spec keeps Today's top to one row. And the old per-chip `offsetTop` measure: it needed a second render to settle, and its chips had uneven widths. A wider 10 rem card left most cards empty and showed only four habits on a laptop.

### D3. Stacked on a narrow list

Below a 30 rem list width (a phone, or a list beside the docked panel) the card stacks the mark above the title (11.5 px, up to two lines, centred), and the measure is visually hidden but still read. Three habits and a "+N" link fit on a 390 px phone, against two chips before. On the phone the cards take its card radius (`rounded-phone-card`) and line up with the cards above them.

## Data model

None. Nothing new is stored. The measure and the marks come from the rows and tallies the device already holds (`habitStats`, `threadDays`, `useHabitOptions`).

## Interface budget

The strip stays one row of content above Today's first group: one label and one row of cards, about 72 px on a wide list and 98 px stacked, against 32 px before. It adds no chrome row, no task property, no sidebar destination, no scroll region and no shortcut.

## Size

No dependency. `DayMark` and `useHabitOptions` are small and already loaded by the Habits screen. The amount step is read inline, so the amount planning stays off the first load. Measured by `make bundle-budget` (tasks).

## Phone

The phone UI renders the same component, so it gets the stacked cards (D3) on its Today. The tests in `phoneListParts.test.tsx` keep passing: the strip comes before the rows, and the check is named "Check in Stretch".
