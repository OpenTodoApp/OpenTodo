## Why

The sign-in page, `/healthz`, `/api/v1/health`, `/api/v1/auth/status` and `/api/v1/openapi.json` tell anyone which release a server runs, so a scanner can pick servers that run a release with a known flaw without signing in (GitHub issue #2827).

## What Changes

- `/healthz` and `/api/v1/health` answer `"version": ""` to a request without a valid session or API token, and the version to one with it. The field stays, because the Android and iPhone apps that shipped require it; `app_sign_in` and `app_sso` stay for everyone.
- `/api/v1/auth/status` carries `"version": ""` until the request is signed in.
- `/api/v1/openapi.json` carries `info.version: "1"` (the API's version) without a session or token, and the server's version with one, cached by the client alone.
- The sign-in card's footer drops the version: "OpenTodo · AGPL-3.0 · no tracking, no telemetry" ("Powered by OpenTodo · …" on a branded instance).
- The Obsidian plugin sends its token to the health route, so it still learns the version it checks.

## Capabilities

### New Capabilities

### Modified Capabilities
- `http-api`: the health routes give the version only with a session or token.
- `api-description`: the served description gives the server's version only with a session or token.
- `instance-branding`: the sign-in footer names no version.
- `self-hosting`: the built version is reported to signed-in requests.

## Out of scope

- The signed web app's file list (`/app-manifest.json`) and the compiled app, which the service worker reads before sign-in to install and check the app: they name the web app's release and are the same files for every server of that release. Hiding them would break signed-web-app verification.
- Settings › About, the sidebar's brand line and every route that needs a session: unchanged.

## Impact

- `internal/httpapi` (health, auth status, OpenAPI route), `web/src/app` (sign-in footer, locales), `obsidian/src` (health with the token). No op, no migration, no new route, no new environment variable. Advances no ROADMAP row; it answers issue #2827.
