# Proposal

## Why

Issue #2211: since 1.11 the phone lists (a project, the Inbox) hold fewer tasks on a screen. In 1.0 a phone row with a one-line title was 44 px (the responsive desktop row, `.row-pad > [data-row-open]`). The phone row that 1.11 introduced (`PhoneRow`, change phone-ui-trial) made its check, its open control, its fold and its end cell 56 px (`h-14`), although its requirement asks only for a check of at least 44 px. With the card's hairline that is 57 px a row, about 30 % more than 1.0, and the Density preference, whose Compact is how a person asks for tighter rows, does nothing on a phone.

## What Changes

- A phone row with a one-line title is 48 px in Comfortable (12 px above and below the title's 24 px line) and 44 px in Compact, the 1.0 height. Its check, tick box, mark, fold and end cell are the row's height, so each target stays at least 44 px (WCAG 2.2 target size) and their pressed colour stays a 32 px circle.
- A row with a second title line or a line of facts grows by those lines only, as before.
- The Density preference applies to the phone row; nothing new in Settings.

## Out of scope

- The habit rows of the phone Habits screen (their ring and the seven days keep 56 px).
- The group headers, the cards and the light behind the title (#2190 is a wider review of the phone screens).
- No ROADMAP item: a fix of a regression in 1.11's phone screens.

## Impact

- `web/src/index.css` (`--phone-row`, `--phone-row-pad`), `web/src/phone/components/PhoneRow.tsx`. Presentation only: no data, op or sync change, no dependency, no new environment variable.
- Interface budget: unchanged; no chrome row, property, scroll region or shortcut is added.
