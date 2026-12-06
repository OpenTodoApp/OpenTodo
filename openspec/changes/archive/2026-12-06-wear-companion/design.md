# Design: Wear OS companion app (`wear-companion`)

## D1. Channel decision (native-surfaces D8)

Uses the Google Play Services Wearable Data Layer (`com.google.android.gms:play-services-wearable`) so the watch requires no separate login or server token and works with end-to-end encrypted accounts.

- Phone `:app`: `src/wear/java` (Data Layer transport + `WearListenerService`) is compiled into `debug` and `-Popentodo.play=true` / `-Popentodo.wear=true` builds; `src/nowear/java` (no-op transport) is compiled into the default GitHub/F-Droid `release` build so `checkDependencies` keeps F-Droid 100% Play-Services-free.
- Watch `:wear`: standalone Compose for Wear OS module with matching `applicationId` (`app.opentodo`, `.debug` suffix in `debug`) so Data Layer messages pair automatically.

## D2. Data & Action protocol

- Phone → Watch (`DataClient` at `/opentodo/snapshot`): `json` (published widget JSON) and `sentAt` (epoch ms).
- Watch → Phone (`MessageClient` at `/opentodo/action`): UTF-8 JSON `{kind, id, date, text}`:
  - `complete`: calls `WidgetStore.complete(context, id, date)`.
  - `add`: calls `HiddenRun.enqueueOnce(context, QuickAddNotification.addPath(text, id))`.
  - `habit`: toggles a habit (when habit widgets are enabled) or refreshes `/habits`.
  - `refresh`: re-pushes current stored snapshot immediately and enqueues `HiddenRun.enqueueOnce(context, "/")`.

## D3. Watch surfaces

1. **App (`MainActivity`)**: 2-page horizontal pager (`Today` + `Habits`) using `ScalingLazyColumn`, `TimeText`, OLED dark palette matching OpenTodo's dark theme, priority circles, optimistic completion/check-in with haptic feedback, and `RemoteInput` voice/keyboard capture.
2. **Tile (`OpenTodoTileService`)**: ProtoLayout tile showing Today's count, up to 3 top tasks, and a quick `+` voice add action.
3. **Complication (`OpenTodoComplicationService`)**: `SHORT_TEXT`, `LONG_TEXT`, `RANGED_VALUE`, and `SMALL_IMAGE` data source refreshed automatically whenever a new snapshot arrives.
