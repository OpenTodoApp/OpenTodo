# Proposal

## Why

Since 1.24.0 the iOS and Android apps open the native screens by default (`native-default`). A native row shows the phone row's facts only (due, deadline, subtasks, repeat, project, labels) on one line, and ignores the list's row layout. So the assignee, the estimate, the start, the origin and the energy are gone from the rows (#3367: #3374 to #3378), and a Detailed list no longer shows the start of a task's notes (#3344), while the web list (Native screens off) still shows them all under Show on rows.

## What Changes

- **A native row follows Show on rows.** After the phone row's facts it shows the start, the estimate, the energy, the assignee (in a shared project, "You" for the person) and the origin, in the web row's words, each left out when Show on rows hides it.
- **A native row follows the list's layout.** In One line the row keeps one line of at most four facts. In Detailed it shows every fact, four to a line, and the first two lines of the task's notes as plain text under the title (the notes preview of the board card and the detailed web row: decrypted on the device, nothing for notes it cannot decrypt), left out when Notes is hidden.
- **Only for shells that draw them.** The shells list a new capability, `row-details`; the web app sends the new facts, `detailed` and `notes` only to them. An older app keeps the rows it reads now (its contract refuses more than five facts).

Not **BREAKING**: no op field, entity, route, setting, env var or dependency. The bridge contract gains one capability value and two optional row fields, and a row may carry up to twelve facts; all additive, and gated on the capability.

Out of scope: icons for the facts; the assignee's avatar; the parent line of a Detailed row; custom field values on native rows.

## Capabilities

### Modified Capabilities

- `native-surfaces`: a new requirement "Native rows follow Show on rows and the row layout".

## Impact

- Contract: `mobile/contract/schema/shell.json` (`row-details`), `channel.json` (`ShellRowView.detailed`, `notes`, `facts` up to 12), generated files, fixture `list-detailed.json`.
- Web: `web/src/app/surfaces/listParts.ts`, new `useRowDetails.ts`, `useListView.ts`, `useTodayView.ts`; `startWords` moves from `TaskRow.tsx` to `web/src/lib/startWords.ts`; `factsOf` can keep every fact.
- Android: `Bridge.kt`, `kit/TaskRow.kt`, `surfaces/list/ListScreen.kt`. iOS: `Bridge.swift`, `Kit/TaskRow.swift`, `Surfaces/List/TodayParts.swift`.
- No server, sync or schema change.
