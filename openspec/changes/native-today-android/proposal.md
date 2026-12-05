# Native Today on Android

Step 4 of the umbrella change `native-surfaces` (phase 2). It is the first native list, and the model for every list after it. Read the umbrella's design for views (D2), intents (D3), encrypted accounts (D6) and the promotion rule (D7).

## Why

Today is the screen people open most. It is where scrolling, completing and rescheduling happen many times a day, so it is where native physics and instant start are felt first. It also exercises every part of the architecture: a live view, optimistic intents, undo, an encrypted account, a cold start from a snapshot and parts that stay web.

## What Changes

- **The `today` view** in the web app: the screen's header data, the tiles (Done today, Up next, Late), the groups (Earlier with its Reschedule action, the day's groups as the phone shows them, Done today when shown), each row as a row view with the details the phone row shows, the events of today, and **cards** for the parts the native screen draws as a summary (briefing, habits, away notice, Close the day, the planned and tracked totals). The web app computes all of it with the code the phone Today uses.
- **Task intents**: `complete`, `uncomplete`, `reschedule` (one task or a group: Today, Tomorrow, Next week, a date), `set-priority`, `move` (to a project), `delete`, `reorder` (within a group, where the phone allows it) and `undo`, each applied by the web app exactly as the phone's action.
- **The native Today on Android**, inside the native frame: the header with the accent light and the menu, the tiles, the groups with `SectionHeader`, every task as a `TaskRow` with the circle, swipe right to complete and swipe left to schedule (opening the web date sheet until a native one exists), a hold for the row's menu (native, listing the row view's actions), drag to reorder where allowed, pull to sync, Undo in a native toast, and the empty state. Tapping a row opens the task page as a hosted web page, pushed by the frame.
- **Parts that stay web for now**: the briefing, the habits strip, the away notice, Close the day and the totals are drawn as compact native cards that show the summary the view gives and open the matching web page or sheet on a tap. This keeps every requirement of the phone Today either native or one tap away (umbrella D7, parity).
- **Instant start**: the last `today` view is kept on the device under the widget rules, and drawn on a cold start before the web app is ready. Intents made before the web app is ready wait and are applied once it is.
- **Measured** against the umbrella's budgets: first row from a snapshot within 400 ms, no frame over 16 ms while flinging a 200-row Today, and a view computed in under 8 ms for 200 rows.

Not **BREAKING**. No new environment variable, no op field and no server change. With Native screens off, Today is the web Today.

## Out of scope

- Upcoming, Inbox, projects and labels (`native-lists-android`), quick add (`native-quick-add`) and a native date sheet (`native-quick-add` provides the date picker for both).
- Native habits check-ins, briefing and Close the day: cards only, as above.
- Multi-select and bulk actions: opening selection switches to the web Today for that session of selection.
- iOS (`native-today-ios`, phase 5) and tablets (`native-tablet-android`).

ROADMAP.md: "Native surfaces", phase 2.

## Capabilities

### New Capabilities

None. This step adds to `native-surfaces` (introduced by the umbrella), and its delta carries the capability's purpose in case it is archived first.

### Modified Capabilities

- `native-surfaces`: the native Today on Android, its parity with the phone Today, its cards and its start from a snapshot.
- `native-shells`: the `today` view and the task intents of bridge version 2.

## Impact

- New: `web/src/lib/views/today.ts` (provider), `web/src/lib/intents/tasks.ts` (handlers), `mobile/android/app/src/main/java/app/opentodo/surfaces/today/`.
- Changed: the contract (`today`, row views, cards, task intents), `parity.json` (Today's entry), `docs/android-app.md`, `docs/performance.md` (the view's budget row).
- Size: the providers and handlers are in the lazy channel chunk, so the web first load is unchanged. Android: about 0.15 MB.
