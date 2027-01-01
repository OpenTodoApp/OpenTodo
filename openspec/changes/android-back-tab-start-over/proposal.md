## Why

On Android, every tap on a place of the bottom bar adds a step to the app's history, and Back walks back through all of them: open a task, tap Today, open another, tap Today, five times, and Back from the fifth task replays every task and Today before the sidebar opens and the app leaves (discussion 4093, issue 4095). After leaving with Back the app also comes back on the screen it left, not on the start view.

## What Changes

- With native screens on, choosing a place in the bottom bar (a plain tap, not a hold) starts Back over from that place: the screens before it and the web view's history are dropped, so Back from a task opened there returns to that place, then opens the sidebar, then leaves.
- When Back leaves the app from its first screen, the page goes to the start view in place of the screen it was on, so the app comes back there (a start view of "Last used" keeps the screen).
- Out of scope: the web bottom bar with native screens off (a page cannot drop browser history), the sidebar's destinations, iPhone (no system Back). No ROADMAP item; a fix to the Android shell's Back.

## Impact

- `mobile/android` frame (`Frame.kt`, `NavStack.kt`) and `web/src/app/Shell.tsx`. No bridge schema change, no data, no op.
