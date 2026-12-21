# Design

## D1. The argument

`AppBannerArgument` (Go) and `withAppBanner` (the service worker) add `?complete` when the page's query has `complete`, whatever its value, and nothing else from the query: the argument stays a fixed shape that the page's address cannot extend. The shared vectors (`web/src/lib/appBanner.vectors.json`) gain query cases, so both copies stay the same.

## D2. The app

`AppModel.handle(url:)` checks the handed-over address as before (`taskID(webLink:server:)`, the configured server only). With `complete` in its query it loads `/task/<id>?complete`, the id escaped to unreserved characters; the web app reads it with its shell actions and asks (complete-link D2). Without it, `/?task=<id>` as before. Swift reads no task and writes nothing.

## Security

Unchanged: the address is checked against the configured server, carries no secret, and the web app asks before anything is written.

## Data model

None.

## Interface budget

No new element: the existing question of complete-link, reached from one more place.
