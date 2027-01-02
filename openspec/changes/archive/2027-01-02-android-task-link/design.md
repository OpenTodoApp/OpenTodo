## Context

A self-hosted server can have any origin. Android verifies HTTPS App Links for hosts declared in an APK. Safari already offers an explicit handoff from the task page, including for a person signed in only in the app.

## Goals / Non-Goals

Offer the same choice to Android users without intercepting HTTPS, guessing whether an app is installed, or changing the server or sign-in flow. The browser and app remain usable independently.

## Decisions

1. Render the action in the web app. Both a fresh response and a service worker navigation run the same code. Read the current page's origin and the same escaped task id and completion flag as the Safari banner. Show the action outside the sign-in gate. Use the existing banner row and dismissal controls and keep the action reachable inside a browser completion dialog.
2. Use a user-activated Android intent link targeting the official package. A fixed install fallback contains no server or task details. No timer, automatic redirect, domain reservation or network request is needed to show the action.
3. Give `opentodo://open` its own filter and validate the envelope and nested address as untrusted input. Compare against the configured server before navigation. Build a local path from a single validated task segment and the presence of `complete`. Never forward the supplied URL, intent extras or other query words to the web view.
4. Reuse foreground detail navigation where available. A completion link needs a page load so the existing visible confirmation handles it. The shell performs no write and starts no background run.
5. Hold the validated path until the activity has checked its lock. Cancelling authentication keeps it pending. A later task navigation supersedes a previous question, including one still waiting for sync.
6. Like the demo banner, the row takes its own space above the page. A floating button can cover the comment field or an update notice on a phone. Keep the page mounted when the action is dismissed or the route changes so an unfinished edit stays in place.

## Risks / Trade-offs

- Custom schemes have no domain ownership proof. Targeting the official package limits interception. The receiving app still verifies every link independently.
- An older app may have no handler. The browser remains the normal way to access the task and can offer installation. Older servers continue serving their existing task pages.
- A locked, signed-out or offline user depends on the same authentication and local data as an ordinary task page. The handoff grants no access.
