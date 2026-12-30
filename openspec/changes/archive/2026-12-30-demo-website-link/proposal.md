# Demo website link

## Why
The public demo has no link to open-todo.app on its sign-in card or in its banner. Someone who arrives there from a post or a search can try the app and leave without finding what it is, how to install it or where to read more.

## What Changes
- The demo's banner has a link to the website, labelled "open-todo.app", at every width and also beside the write-limit notice.
- The demo's sign-in card and the "sandbox has expired" screen have the same link.
- The banner can no longer be dismissed, so the link is always in sight.
- Below 640 px "Learn more" moves from the banner's line into Details, to make room.
- The demos of OpenTodo Family and OpenTodo Read get the same link to their own websites, in their repositories.

## Capabilities

### Modified Capabilities
- `demo-mode`: the banner, the sign-in card and the expiry screen lead to the website.

## Impact
Web app only, on demo instances only. No route, no request by the app, no dependency.
