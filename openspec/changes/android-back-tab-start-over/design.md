## D1: The frame decides, from the press it sent

The native bar's tap goes to the web app as the `tab` (or `item`) intent, and the web app answers with `navigated`. The frame keeps the time of a plain press (a hold, which can open a task, and Search keep none) and, on the next `navigated`, starts over when it is a push to a screen of depth 0 that is a place of the bar, within 1.5 s of the press. Starting over keeps only the top screen of the stack and clears the web view's back/forward list (`WebView.clearHistory`, posted after the entry is committed). Every `navigated` forgets the press, so a tap on the tab already open (no navigation) never carries over to a later screen. Nothing new crosses the bridge.

## D2: The start view on the way out

The page's `root-back` handler already declines when the drawer Back opened is open (the app leaves). It then replaces the current entry with the start view's route (`launchRoute`; nothing for "Last used"), so the app is on its start view when it is shown again. Reached at start, the Inbox page is replaced by itself and nothing changes.

## Budgets

No new screen, chrome or shortcut; the entry bundle grows by a few bytes.
