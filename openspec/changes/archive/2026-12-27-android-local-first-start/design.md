## Context

The app already supports an unconfirmed local session when the first account check takes two seconds. A visible Android shell can recognize a returning local account earlier. The native frame can separately delay opening a requested detail while it restores a picture of a different list.

## Goals / Non-Goals

Start from an existing, matching local account. Keep the same server check, encryption checks and sign-out paths. Browsers and background workers retain their current startup. Keep normal launcher restoration.

## Decisions

- Read the local owner alongside the status request and use the existing unconfirmed phase only for an eligible account. A shorter global timeout would also affect browsers, first sign-in and background actions. Do not start a second sync or assume a successful login.
- The answer or a newer read supersedes local startup. Check cached restrictions and encryption before showing local content. Keep offline edits in the existing op log. Hold manual refreshes and delayed requests at the sync entry points while the account is unconfirmed. The first permitted exchange picks up the queued changes.
- For an external detail link, start the WebView directly. The image of the last list is useful at the root and misleading over a different page.
- Keep the frame's existing composition and WebView setup. In an alternating emulator test the earlier first layout from postponing hidden layers did not consistently improve the time to the actual title. Beginning WebView startup earlier did not help either.
- On a phone, start loading the requested screen alongside its phone chrome while the local copy opens. Loading all phone screens at launch would cost bandwidth even for an ordinary list visit. Keep the existing lazy import retry path.
- Once the local owner, enrolment and encryption checks pass, read only the linked task to choose which screen to prepare. Preloading both screens would slow down both kinds of link. The route and current feature settings still decide which page to show. A failed read or module load must not hold up rendering.

## Risks / Trade-offs

- Account changes while opening → retain the usual clearing, revocation, enrolment and unlock paths. No sync or relay before the status resolves or fails.
- Local read unavailable → keep normal startup available. Avoid extra work on other platforms.
- A cold launch still needs the web app → measure the time until a real destination appears with fast and slow account checks.
- A speculative read could make ordinary task links slower. Compare the habit, widget and notification launches separately on the same APK and inspect the requested modules.

## Migration Plan

The web change and Android launch change deploy and roll back independently. No data migration, new dependencies or permissions. The same screens keep the existing chrome, task properties, sidebar, scroll regions and shortcuts within the interface budget. Check first-load size with `make bundle-budget`.
