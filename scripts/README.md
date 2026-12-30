# scripts

## `cli-smoke.sh`

End-to-end check of the `ot` command-line client: starts `bin/opentodo` on a throwaway port and data directory, creates the owner account, then runs `ot login`, `project add`, `add`, `list --json`, `done` (by id prefix), the exit-code contract, `export` and `auth logout`. Prints `CLI OK` on success; CI runs it in the server job.

```bash
make cli-smoke                 # builds bin/opentodo and bin/ot, then runs the script
OPENTODO_SMOKE_PORT=18081 ./scripts/cli-smoke.sh
```

## `fuzz.sh`

Runs every Go fuzz target (`func FuzzXxx` in a `*_test.go` file) one after another, for 30 seconds each by default. The targets cover the parsers of untrusted input: quick add, recurrence, filters, passkey data (WebAuthn), email, calendar feeds, CalDAV and calendar sync XML, imports and the vault's Markdown. Their seed inputs, and any failing input committed under `<package>/testdata/fuzz/`, also run in every plain `go test`. The nightly workflow runs this script with a minute per target.

```bash
make web                                   # the Go tests need the web build
scripts/fuzz.sh                            # 30s per target
scripts/fuzz.sh 5m ./internal/email        # one package, longer
```

When a target fails, Go writes the input to `<package>/testdata/fuzz/<FuzzXxx>/`; commit it with the fix so it stays a regression test.

## `lib/harness.mjs`

What every browser script shares (OpenSpec change `ui-workbench`, D3), so none keeps its own copy:

- `loadPlaywright()`: Playwright from this checkout, else from the global npm root (installed at the version in `.playwright-version`, the one Playwright pin the Makefile and the workflows read). `launch(pw, engine, opts)` honours `CHROMIUM_PATH` and `WEBKIT_PATH`.
- `startServer({ env, demo, dataDir, db, port, host, baseUrl, output })`: `bin/opentodo` (`OPENTODO_BIN`) on a free port (`freePort()`) and a fresh temporary data directory, resolved once `/healthz` answers; `stop()` ends it and removes the directory, and every server still running stops when the script exits. `output: 'on-failure'` prints the server's output when the script fails. `serverFromEnv(opts)` uses `OPENTODO_URL` instead when it is set.
- `newContext(browser, { width, theme, lang, touch, hide })` and `contextOptions()`: one context per width (below 768 px a touch phone), theme and language, in UTC; `hide` adds `HIDE_CSS` (demo banner, caret, transitions). `VIEWPORTS` (small phone 360×740, phone 390×844, tablet 768×1024, desktop 1280×800, wide 1440×900), `heightFor(width)`, `settle(page, ms)`.

```bash
node --test scripts/lib/*.test.mjs     # in make repo-check; a stand-in server, no Playwright needed
```

## `e2e-smoke.mjs`

Drives the production binary in headless Chromium through the whole walking skeleton: owner setup, capture, natural-language quick add (preview chips, then the parsed date and priority checked on the server), projects, detail edits, keyboard shortcuts, views, sync verified through the REST API, a second device, an offline edit that uploads on reconnect, settings and tokens, mobile layout. Selectors are scoped by role and label (a task row is the button whose name starts with its title; detail fields are looked up inside the detail panel), so the Parent task picker and subtask lists never make them ambiguous. Pass a directory as the first argument to also save screenshots of the run.

It starts `bin/opentodo` on a fresh data directory itself (`lib/harness.mjs`) and creates the owner account:

```bash
make build
npm i -g playwright@$(cat .playwright-version) && npx playwright install chromium   # once
node scripts/e2e-smoke.mjs [screenshot-dir]
# or, with a Chromium already on disk:
CHROMIUM_PATH=/path/to/chrome node scripts/e2e-smoke.mjs
```

Environment: `OPENTODO_BIN` (default `bin/opentodo`), `OPENTODO_URL` (a server you started on a fresh data directory, instead of its own), `CHROMIUM_PATH` (optional). Exit code is non-zero on any failed step or browser console error, and the server's output is printed then.

## `e2e-views.mjs`

Browser check of saved views and dashboards (OpenSpec change `custom-views`) with two devices (two browser contexts on one account): saving from the Filter view with `s`, editing the query, grouping by due date and sorting, sidebar order and counts on both devices, unpin and the `g v` overview, a dashboard with three panels (Tab / Shift+Tab, live counts, the "View removed" placeholder, stacking at phone width), the per-device start view and its fallback after a deletion elsewhere, and a view saved offline on one device, then edited offline on both, converging after reconnect. Seeds its data through the REST API on a fresh server of its own, like the smoke test; pass a directory to also save screenshots:

```bash
make build
npm i -g playwright@$(cat .playwright-version) && npx playwright install chromium   # once
node scripts/e2e-views.mjs [screenshot-dir]
# or, with a Chromium already on disk:
CHROMIUM_PATH=/path/to/chrome node scripts/e2e-views.mjs
```

## `e2e-sidebar.mjs`

Browser check of the sidebar on short screens (OpenSpec change `sidebar-small-screens`, GitHub issue 2193): with every destination promoted, favourites, labels, saved views and fourteen projects, the last project and the last favourite can be scrolled to and clicked, the footer stays on screen and the page never scrolls, as a column at 1024×600, 800×500 and 1280×720 and as the phone drawer at 512×1036 and 390×640. It starts its own fresh server, like `e2e-views.mjs`; pass a directory to also save screenshots:

```bash
node scripts/e2e-sidebar.mjs [screenshot-dir]
```

## `e2e-habits.mjs`

Browser check of Habits (OpenSpec change `habits-home`): a new account sees no habit control and the Habits address says Habits is off; turning on **Track as a habit** turns Habits on with its one message; Today then lists the habit in its strip and not as a row; the Habits screen checks it in with Space. It starts its own fresh server, like `e2e-views.mjs`:

```bash
node scripts/e2e-habits.mjs
```

## `e2e-phone.mjs`

The phone UI (`phone-ui-trial`, `phone-lists`) on a phone with touch: a hold opens the row's menu, a hold and a move reorders and the order survives a reload, a swipe completes and Undo brings the task back, Select tasks ticks rows and a bulk action writes them, a tap opens the task page and Back returns, and the other lists open as phone lists. It starts its own fresh server.

```sh
node scripts/e2e-phone.mjs
```

## `e2e-offline.mjs`

Offline start of the built app, run by `make e2e`: it sets up the owner on a **fresh** server, adds a task, waits until the built service worker controls the page and checks the web app manifest, then turns the network off and reloads. The app must open from the precache with the task from IndexedDB, a request to `/api/*` must fail rather than be answered from a cache, and a task added offline must reach the server once the network is back. Last, with `/api/*` held unanswered (a weak connection), a reload must open the local copy within ten seconds, well before the request's own deadline.

```bash
make build
node scripts/e2e-offline.mjs
```

The unit tests of the built service worker and manifest (`web/src/lib/serviceWorker.test.ts`, `web/src/ui/workbench.test.ts`) skip without a build; `npm run test:built` (in `web/`, after `npm run build`) runs them with `REQUIRE_BUILT=1`, which fails instead of skipping. CI runs it after the web build.

## `e2e-language.mjs`

The device's language only (OpenSpec change `precache-device-language`), run by `make e2e`: a browser set to German registers the owner on a **fresh** server and opens the app. Once the built service worker controls the page, its caches must hold the German interface catalogue and no other, and an offline reload must still show German.

```bash
make build
node scripts/e2e-language.mjs
```

## `e2e-revoked.mjs`

A revoked device (OpenSpec change `revoked-device-wipe`), run by `make e2e`: two browser contexts are two devices of the owner on a **fresh** server. The phone receives a task and queues one offline; the laptop signs out everywhere. When the phone reconnects and reloads it must show "This device was signed out and its data was removed.", its IndexedDB must hold no task and no queued change, and its session cookie must be gone.

```bash
make build
node scripts/e2e-revoked.mjs
```

## `e2e-network.mjs`

Network audit for locations and maps (OpenSpec change `task-locations`, task 7.1), run by `make e2e`. It starts a fake tile and Photon provider on localhost and two fresh servers of its own (`OPENTODO_BIN`, default `bin/opentodo`), one with `OPENTODO_MAPS=off` and one with maps on, both pointed at the fake with `OPENTODO_MAPS_TILES_URL` and `OPENTODO_MAPS_GEOCODER_URL`, so nothing reaches OpenFreeMap or Photon. In each it opens a task with a location, its location editor (searching an address when maps are on) and the Locations page, and fails when the browser contacts any origin but the server's, when the server contacts the provider with maps off, or when a provider request with maps on lacks OpenTodo's User-Agent or carries the viewer's cookie, token or address. The map draws through SwiftShader WebGL, so tiles are really requested.

```bash
make web && go build -o bin/opentodo ./cmd/opentodo
node scripts/e2e-network.mjs
```

## `e2e-layout.mjs`

Layout check (OpenSpec change `mobile-layout`), run by the `layout` CI job: seeds a fresh server through the API, then opens every screen (Inbox, Today, Upcoming, Assigned, Day, Week, Completed, Filter, Trash, Activity, a project in list and board layout, a saved view, a dashboard, a label, Labels, Views, Settings, Import, sign-in) and every overlay reachable from it (notifications, keyboard help, the sidebar drawer and its view menu, the task panel, the label, assignee and mention pickers, the reminder toast, the project, section, label and view menus, share, rename and new-dashboard prompts, voice consent, the delete-account confirmation) at 360, 390 and 768 px, light and dark, in Chromium and WebKit, with a touch screen. It fails when a page scrolls sideways outside a `data-scroll-x` region, an overlay or its close control is outside the viewport or covered, an overlay does not close with Escape, its close button or a tap outside, focus does not return to the trigger, scrolling inside an overlay moves the page behind (Chromium; mobile WebKit has no wheel events), or a control is smaller than 44 × 44 px or only visible on hover. Each failure names screen, overlay, viewport, theme and engine, with a screenshot in the report directory.

```bash
make layout-check              # builds, runs the check on a throwaway server of its own
# or, after make build:
npm i -g playwright@$(cat .playwright-version) && playwright install chromium webkit   # once
node scripts/e2e-layout.mjs [report-dir]
```

Environment: `OPENTODO_BIN`, `OPENTODO_URL` (a server you started on a FRESH data directory, instead of its own), `ENGINES` (default `chromium,webkit`), `WIDTHS` (`360,390,768`), `THEMES` (`light,dark`), `ONLY` (screen names), `CONCURRENCY` (3), `SHOTS=all` (also save a screenshot of every screen and overlay), `CHROMIUM_PATH`, `WEBKIT_PATH`, `OPENTODO_LANG` (an interface language such as `de`: the run writes the synced language preference before capturing, to find labels that a longer translation makes overflow). When you add a screen or an overlay, add it to the `screens()` and `OVERLAYS` tables in `scripts/ux-audit/layout-screens.mjs` and an entry to the screen inventory. The seed (`ux-audit/seed.mjs`), the screens and overlay openers (`ux-audit/layout-screens.mjs`) and the page measurements (`ux-audit/measure.mjs`) are shared with the interface audit. With `OPENTODO_LANG` set to another language, each screen is checked once a heading, a task row or an alert shows, without its overlays or layout switches (their openers find controls by English names); CI runs a German leg at 360 px.

## `e2e-safe-area.mjs`

Safe-area check (GitHub issue 973), a leg of the `layout` CI job: the layout check's screens and overlays (plus Focus and the theme editor) as the installed app (standalone display mode) on an iPhone with a Dynamic Island, in portrait (390 × 844, insets 59 px top and 34 px bottom) and landscape (844 × 390, 59 px left and right, 21 px bottom). It fails when a control that can be tapped sits in an inset (`insetOverlaps` in `ux-audit/measure.mjs`), or when a phone sheet's Close button rises under the top inset with the keyboard open. Chromium emulates the insets through the DevTools protocol, so `env()` itself answers; WebKit sets the app's `--safe-*` tokens instead.

```bash
make safe-area-check            # builds, runs the check on a throwaway server of its own
node scripts/e2e-safe-area.mjs [report-dir]   # after make build
```

Environment: `OPENTODO_BIN`, `OPENTODO_URL` (as the layout check), `ENGINES` (default `chromium`), `ORIENTATIONS` (`portrait,landscape`), `ONLY` (screen names), `SHOTS=all`, `LAYOUT_DATE`, `CHROMIUM_PATH`, `WEBKIT_PATH`.

Every screen, and every overlay on its own, is also run through axe-core in light and dark; serious and critical issues (colour contrast below WCAG AA, missing names and labels, invalid roles or ARIA) fail the check. The check also covers the in-app Help (OpenSpec change `user-documentation`): Help is opened offline from the service worker's precache (Chromium), and the contextual help panel is opened over the share dialog with an email typed into it, which must still be there after the panel closes. axe-core comes from `web/node_modules` (run `npm ci` in `web/`); the context uses `bypassCSP` so it can be injected.

## `ux-audit/`

The interface audit (OpenSpec change `ux-audit-three-widths`); what it measures is in [Design system](../docs/design-system.md#the-interface-audit).

- `screens.json`: the screen inventory, one entry per screen or overlay: `id`, `route` (a router view), `kind` (`screen`, `overlay`, `settings`, `signed-out`, `display`), `seed`, `frequency` (`daily`, `weekly`, `rare`), `core` (true exactly for daily and weekly), `layoutCheck` (the layout check's screen name or overlay key) or `layoutCheckReason` with `path` and `ready` (a CSS selector), `story` (the story title that shows it), and for overlays `on` (the screen it opens on) and `open` (`overlay`, a layout-check opener, and `steps`: `click`, `clickIfVisible`, `focus`, `type`). `tour: false` marks the two entries no tour can reach.
- To add a route: add its entry; if the layout check opens it, name its screen; otherwise give the reason, a `path` (`{home}`, `{quotes}` and the other seed ids are filled in) and a `ready` selector. Mark it daily or weekly only if it is, and then give it a story.
- `ux-audit.test.mjs` (in `make ui-lint`): every router view has an entry, every `layoutCheck` name exists, `core` matches the frequency, overlays say how they open, and the `pr` set of `shot.mjs` names layout-check screens; plus the report's ranking.
- `stories.mjs` (in `make ui-lint`): every core entry's story title exists.
- `tour.mjs`, `report.mjs`, `audit-measures.mjs`, `measure.test.mjs` (fixture tests in Chromium, run by the CI job).
- `settings-heights.mjs` (OpenSpec change `settings-subpages`): the height of every Settings section and sub-page at 1280×800 and 390×844, as the owner of a throwaway server with every owner feature on, as a Markdown table. `TEXT_SIZE`, `SHOTS=<dir>` (a screenshot of each whole page), `THEME=dark`, `JSON=1`, `LIMIT` and `STRICT=1` (exit 1 when a page is taller than `LIMIT` screens, 1.5 by default).

```bash
make ux-audit                                        # builds, runs the tour, prints the report path
ONLY=inbox,today WIDTHS=1280 LANGS=en node scripts/ux-audit/tour.mjs   # a quick local look
```

Environment: `OUT_DIR` (`ux-audit-report`), `ONLY`, `WIDTHS` (`360,768,1280`), `THEMES` (`light,dark`), `LANGS` (`en,de`), `CONCURRENCY` (2), `CHROMIUM_PATH`, `OPENTODO_BIN` (`bin/opentodo`), `UX_AUDIT_STRICT=1`.

## `assistant-eval/`

The assistant eval (OpenSpec change `assistant-eval`, [docs/assistant-eval.md](../docs/assistant-eval.md)): scenarios in `scenarios/*.json` (a seed and the user's turns, each with expectations about blocks, change sets and text) run against a real model provider through `POST /api/v1/assistant/turn`, each on a throwaway `bin/opentodo`. Three runs per scenario, a majority passes. Writes `eval-report/report.md` and `report.json`; exits 1 when a scenario fails. It costs tokens and never runs in CI.

```bash
ASSISTANT_EVAL_PROVIDER=anthropic ASSISTANT_EVAL_KEY=sk-ant-… make assistant-eval
ASSISTANT_EVAL_FAKE=1 node scripts/assistant-eval/run.mjs     # the "fake" scenarios on scripts/fake-llm.mjs, no key
node scripts/assistant-eval/run.mjs --check                   # validate the scenario files
node --test scripts/assistant-eval/*.test.mjs                 # the checks on recorded events (fixtures/)
```

## `caldav-clients/`

The CalDAV verification scenario against real clients (OpenSpec change `caldav-interop`, task 5.2); its results are the rows of the verification table in [Calendar apps](../docs/caldav.md#limits). `run.sh` starts a fresh server on port 18080 with CalDAV on, a recording proxy on 18081 (every request and answer in `$WORK/traffic.jsonl`, the source of the fixtures in `internal/caldav/testdata/<client>/`), then drives the client and prints one `PASS`/`FAIL` line per check: served due forms, deadlines, date shapes, estimates, alarms, completing a repeating task, moves, deletion and incremental sync. Server state is read back through the REST API.

- `thunderbird`: downloads Thunderbird from Mozilla into `$WORK` and runs it headless with Marionette (`mn.py`); `tblib.js` calls its CalDAV provider through the item APIs its task list and task dialog use. Linux only.
- `todoman`: todoman edits a local vdir and vdirsyncer syncs it (both installed into a venv in `$WORK`; `tm.sh` holds their configuration).

```bash
make build && scripts/caldav-clients/run.sh thunderbird
scripts/caldav-clients/run.sh todoman
```

Environment: `OPENTODO_BIN` (`bin/opentodo`), `WORK` (`/tmp/opentodo-caldav-clients`). Needs `python3` with `venv`, `curl` and `fuser`. Not part of CI: it downloads a client and takes a few minutes.

## `e2e-docs.mjs`

Browser check of the docs website (OpenSpec change `user-documentation`), also run by the `docs-site` CI job: builds it into `dist/docs-root/docs` and serves it like the website's nginx does and opens a sample of pages at 360, 390 and 1280 px in light and dark. It fails on sideways scrolling, on serious or critical axe-core issues, when searching "recurring" does not list the recurring guide and the rule or quick add reference, when the result count is not announced or a result does not open with the keyboard, and when a page without JavaScript lacks its heading or working navigation (the search form must be hidden then). Third-party requests (fonts, analytics) are blocked, so the pages must work without them.

```bash
make docs-site-check           # or: node scripts/e2e-docs.mjs [report-dir]
```

Environment: `PAGES` (comma-separated paths), `WIDTHS` (`360,390,1280`), `CHROMIUM_PATH`.

## `shots/docs.mjs` (`make shots SET=docs`)

Captures the user guide's screenshots (`docs/images/<name>-{light,dark}.webp`, plus small `card-<name>-*.webp` thumbnails for the docs landing page) from the seeded demo data. It starts two throwaway servers from a binary itself: a demo instance (`OPENTODO_DEMO=true`, one sandbox, the demo banner hidden) for everyday screens and a fresh ordinary instance for sign-in, settings and sharing screens the demo switches off. Desktop shots are 1200×760 at 1.25×, phone shots 390×780 at 1.5×, WebP quality 0.72, encoded by Chromium; the whole set is about 2.3 MB. The `store-*` shots are F-Droid's phone screenshots instead (`fastlane/metadata/android/en-US/images/phoneScreenshots/<n>.png`, one theme each, 390×780 at 2.5×, PNG). A shot that looks the same as the file already there is not rewritten (`scripts/same-image.mjs`: same size and at most 0.1 % of the pixels more than 24 levels apart), so a re-run only adds the screens that really changed to history. It is run through the one screenshot command, `scripts/shot.mjs` (`SET=docs`, or `SET=stores` for F-Droid's only), never on its own. `make docs-screenshots` builds the web app and a binary that reports the latest released version, takes the docs set, then `make docs`.

```bash
make docs-screenshots
SET=docs ONLY=name,name OPENTODO_BIN=bin/opentodo node scripts/shot.mjs   # a subset
SET=stores OPENTODO_BIN=bin/opentodo node scripts/shot.mjs                   # F-Droid's
```

## `shots/site.mjs` (`make shots SET=site`)

Captures the website's screenshots (`docs/screenshots/site/*.webp`, shipped in the site bundle as `shots/`) from the sample account: `cmd/sampleseed` writes Alex Demo and Sam Rivera into a fresh data directory, a throwaway server from `bin/opentodo` (`OPENTODO_BIN`) runs on it, and the script adds only the server settings the pictures show (CalDAV, webhooks, tokens, backups). The browser's clock is 08:40 UTC on the server's today. A shot that looks the same as the file already there is not rewritten (`scripts/same-image.mjs`). Run it through `scripts/shot.mjs`, never on its own; the website, in [its own repository](https://github.com/OpenTodoApp/OpenTodoWebsite), gets the pictures through the site bundle.

```bash
make build && make shots SET=site
SET=site ONLY=today,board make shots   # a subset
```

## `release-notes.sh`

Prints the `CHANGELOG.md` section for a version, plus install pointers; the release job in CI uses it as the GitHub release body and fails the release when the section is missing.

```bash
./scripts/release-notes.sh 0.2.0
```

## `android-repro.sh`

Checks that the Android release build is reproducible (OpenSpec change `play-production`): builds a tag or commit in a temporary clone and compares it either with a signed release APK (`apksigcopier compare`, F-Droid's check) or with a second build in another path, with another `SOURCE_DATE_EPOCH` and an empty Gradle cache. A mismatch names the files that differ. CI runs it on every release tag and in **Actions → Android reproducible build**; the toolchain it needs is in [`mobile/README.md`](../mobile/README.md#building-the-android-app).

```bash
python3 -m pip install --require-hashes -r scripts/release/requirements-repro.txt   # only for the APK form
scripts/android-repro.sh v0.20.0 opentodo-android-0.20.0.apk
scripts/android-repro.sh HEAD                                                     # two builds of a commit
```

## `ios-walkthrough.sh`

The iPhone walkthrough (macOS with Xcode, after building `bin/opentodo`): for each of four simulators it erases the device, starts a fresh seeded server, runs `WalkthroughTests` and exports the step screenshots from the result bundle as `<device>-<step>.png`, with `summary.txt` listing the accessibility audit's issues. Run by `.github/workflows/ios-walkthrough.yml`; see [`docs/ios-app.md`](../docs/ios-app.md#walkthrough).

```bash
scripts/ios-walkthrough.sh dist/ios-walkthrough
```

## `release/extension-stores.mjs`

Sends the browser extension of a final release to addons.mozilla.org (API v5, a JWT from `AMO_JWT_ISSUER` and `AMO_JWT_SECRET`) and the Chrome Web Store (API v2, the service account in `CHROME_WEBSTORE_SERVICE_ACCOUNT_JSON` and `CHROME_WEBSTORE_PUBLISHER_ID`), each only when the extension's version is newer than the store's. The CI job `extension-stores` runs it after the release; missing secrets, a review still pending or a refusal give a warning, never a failure. Tests against fake store APIs: `node --test scripts/release/extension-stores.test.mjs` (in `make repo-check`).

## `release/play-upload.mjs`

Puts the AAB of a final release on Google Play's internal testing track with the version's CHANGELOG notes (cut to 500 characters), through the Play Developer API with the service account in `PLAY_SERVICE_ACCOUNT_JSON`. The CI job `play` runs it after the release; release candidates upload nothing and missing secrets give a warning. Tests against a fake Play API: `node --test scripts/release/play-upload.test.mjs` (in `make repo-check`).

## `demo-gif.mjs`

Records the demo GIF at the top of `README.md` (`docs/screenshots/demo.gif`): natural-language quick add with its chips, a card moved across a project board, and a task added offline that syncs on reconnect. Needs `ffmpeg` and a **fresh** data directory:

```bash
make build
node scripts/demo-gif.mjs [out.gif]
```

## `i18n-check.mjs` and `i18n/`

Translation checks (OpenSpec change `app-localization`, design D8; see [docs/translating.md](../docs/translating.md)).

- `node scripts/i18n/extract.mjs --write` collects every message the web app passes to `t()`, `t.rich()`, `<T>` and `msg()` (and the server error table) into `web/src/locales/messages.json`, the translators' source list. Run it after adding or changing a message; `make i18n-check` fails while the list is stale.
- `node scripts/i18n-check.mjs` (`make i18n-check`, part of `make check`) checks every catalog in `web/src/locales/`: each source message has an entry and no entry is unused, every message parses, a translation keeps the source's placeholders, tags and plural/select arguments and uses only plural categories its language has, and a "Settings → …" path names the translated sections. A catalog not yet listed in `web/src/locales/index.ts` only gets a summary line ("pl: 412 of 3550").
- `node scripts/i18n/new-language.mjs <code> "<Name>"` scaffolds a new language on every surface (OpenSpec change `more-languages`, design D5): an empty catalog, an empty entry in the service worker's table, the extension's `_locales/<code>/` and the Android `values-<code>/` marked for translation, English copies of the email templates whose first line is `# TODO translate`, an empty quick-add vocabulary and a commented row in the maintainer table. It refuses an invalid or existing code before writing anything and never lists the language (`SHIPPED`, `mail.Languages`, the channel table, `quickadd.Bundled`).
- `node scripts/i18n/status.mjs` (`make i18n-status`) prints a table of language × surface (web app, notifications, extension, Android, iOS, emails, channel messages, vocabulary, Obsidian) with translated / total and the first missing keys. Read-only, never part of `make check`; `--json` prints the same as JSON.
- A `community: true` entry in `SHIPPED` is a community language: `make i18n-check` lets it miss messages while it is at least 90 % complete and named in `docs/translating.md`'s maintainer table, and fails below that. A maintained language must also be complete in the Android shell's strings and in `mail.Languages`.
- `scripts/i18n/untranslated.mjs` is the untranslated-string pass of `make ui-lint`: English text in JSX, in props people read or hear (`aria-label`, `title`, `placeholder`, `label`, …) or rendered as a child in `web/src/app` and `web/src/ui` fails with `file:line`. `scripts/i18n/allow.txt` lists the permanent exceptions (proper nouns, key names, samples).

```bash
make i18n-check                                   # script tests, then the catalog check
node --test scripts/i18n/*.test.mjs scripts/i18n-check.test.mjs
```
