# Change: Configurable left and right swipe actions on Android task rows

## Why

Task rows on Android currently hardcode a single right-swipe action (`Complete`) and left-swipe (`Edit` / `Schedule`). Users want to choose which actions happen when swiping left or right — including configuring multiple actions per side (a swipe-open action tray on short swipe plus a primary full-swipe action).

## What Changes

- Store device-local swipe configuration (`SwipeActionsConfig`: 0–3 ordered actions for Swipe Right and 0–3 ordered actions for Swipe Left) in `Prefs.swipeActions`.
- Provide a Compose Native Kit configuration sheet (`SwipeActionsActivity`) reachable from in-app **Settings → General → Tasks** and **Settings → Appearance → Task details**.
- Inject a touch swipe controller in the Android WebView (`SwipeActions.runtimeScript`) that drives single-action swipes and multi-action swipe trays (plus full-swipe primary trigger) on `li[data-task-id][data-swipeable]` rows and invokes OpenTodo's own row/menu actions so every write goes through the web engine's op log and Undo stack.

## Impact

- Affected specs: `native-shells`
- No server, op-log, API, bridge contract, or third-party dependency changes.
