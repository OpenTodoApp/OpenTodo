## Context

The version was in four public answers and the sign-in page. Native apps (Android, iPhone) run a first-run check on `/api/v1/health` that requires `status: "ok"` and a `version` field that is a string; the web app reads `auth/status` before sign-in; the Obsidian plugin reads the health route to refuse servers older than it supports.

## Decisions

**D1. "Signed in" means a valid session cookie or API token.** The same check `auth/status` uses (`authenticateSession`): any token scope counts, an unknown or revoked one does not. No new policy, no new route.

**D2. The field stays, empty.** `/healthz`, `/api/v1/health` and `auth/status` keep `version`, as `""`, for an anonymous request. Shipped Android apps check `json.has("version")` and iPhone apps `json["version"] as? String`; removing the field would make them call every server "not an OpenTodo server". The web app already treats an empty version as unknown (`rememberServerVersion`, `useServerVersion`). Alternative rejected: drop the field and update the apps (breaks every installed app until it updates).

**D3. The description says the API's version to anyone else.** `info.version` must be a string; the anonymous description carries `"1"`, the version of `/api/v1`, and stays `public` cacheable. The signed-in one carries the server's version and is `private`; both vary on `Authorization` and `Cookie`.

**D4. The Obsidian plugin sends its token to the health route.** It already has the token before it checks the server. A plugin from before this change reads an empty version, which its check treats as unknown and lets through, as it does for a dev build.

## Data model

None.

## Interface budget

The sign-in footer loses one word; no row, property, destination, scroll region or shortcut changes.

## Risks

A monitor that reads the version from `/healthz` without credentials now reads `""`; it can send an API token.
