# The banner keeps a complete link

## Why

GitHub issue #3066: `/task/<id>?complete` (complete-link) asks **Complete task** in the signed-in web app. On iPhone such a link (an NFC tag, a shared link) opens Safari, because the app cannot claim a self-hosted server's links. Safari's Smart App Banner on that page hands the app the task's address without `?complete`, so **Open** shows the task and the question never appears.

## What Changes

- The banner's argument on a page opened with `complete` (any value, or none) is the task's address followed by `?complete`, from the server and from the service worker alike. No other part of the page's query is handed over.
- The iOS app, handed such an address on its configured server, opens `/task/<id>?complete` in the web app, which asks as it does in Safari. Any other task address still opens the task.
- The iOS app page of the guide says so.

No new op field, no new route, no new environment variable, no task logic in Swift: the web app asks and completes through the local-first path.

## Out of scope

- Opening the app straight from the link (associated domains): a self-hosted server's address cannot be built into the app.
- Android: the Android app does not claim the server's links, and its browser already asks.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `native-shells`: the banner hands a complete link to the iPhone app, which asks.
