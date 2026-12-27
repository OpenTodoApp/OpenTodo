# Design

## Context

An Outlook add-in is a manifest plus web pages. Outlook loads the pages from the addresses in the manifest; they use `office.js` to read the open item. Every OpenTodo server has its own address, so one manifest per server is the natural shape. Checked against Microsoft's documentation on 2026-12-27: sideloading by file works in Outlook on the web, new and classic Windows and Mac ("Add from URL" was removed); add-ins in Outlook on mobile need the add-in only (XML) manifest, as the unified manifest is not supported there; a dialog opened with `displayDialogAsync` must start on the same domain as the page that opens it; `office.js` must be referenced from Microsoft's CDN for store add-ins, and its loader fetches host-specific files from there.

## Decisions

### D1 One XML manifest per server, generated on request
`GET /outlook/manifest.xml` (signed in) writes the add-in only manifest with this server's origin in `SourceLocation`, `FunctionFile`, icons and `AppDomains`. Its `Id` is a UUID derived from the server's origin, so a new download replaces the installed add-in instead of adding a second. The origin is `BaseURL` when configured, else the request's origin (`publicOrigin`, as the CalDAV address and feeds use it); Outlook requires https, so the route answers 409 `outlook_needs_https` otherwise and Settings, on a page not served over https, explains instead of offering the download. The display name stays "OpenTodo" (not the instance's branding), so the manifest needs no escaping. XML rather than the unified manifest because only XML reaches Outlook on mobile and classic Outlook equally.

### D2 One command, no task pane (variant A)
The button is an `ExecuteFunction` command in `MessageReadCommandSurface` (and `MobileMessageReadCommandSurface`). Its function file `/outlook/command.html` reads `item.subject`, `item.from` and the item id, converts the id to a REST id and builds the Outlook on the web deep link (`https://outlook.office.com/mail/deeplink/read/<id>`, or `outlook.live.com` for a consumer mailbox), then opens `/share?title=…&text=From: …&url=…` with `displayDialogAsync`. The capture screen is a top-level window on the server, so it uses the person's existing sign-in (first time in desktop Outlook: the sign-in screen, then back to the capture screen, as "Capture when signed out" already does). No token, no CORS. Where the dialog API is missing, `openBrowserWindow` opens the same address.

### D3 Closing the dialog
`/share` opened with `via=outlook` goes, after Save or Cancel, to `/outlook/done.html`, which calls `messageParent`; the command page closes the dialog and calls `event.completed()`. The service worker leaves every GET under `/outlook/` to the server, so this navigation gets the server's page and policy rather than the app shell, and its scripts are not checked against the signed app list (they are the server's, like its API answers).

### D4 Outlook links in the capture screen
`share.ts` recognises an Outlook message link (`outlook.office.com`, `outlook.office365.com`, `outlook.live.com`, `outlook.cloud.microsoft`, path `/mail/…/id/…` or `/mail/deeplink/read/…`) and saves `{kind: "email", provider: "outlook", id, url, title}`, the same origin the extension's Quick save writes. Pure, on the device, no request.

### D5 Public static pages, narrow CSP
`/outlook/command.html`, `/outlook/done.html` and `/outlook/icon-*.png` are public (`public("Outlook loads the add-in's pages without the server's cookies; they are static and carry no data")`). Their CSP allows `script-src 'self' https://officeapis.public.onecdn.static.microsoft` and `frame-ancestors` the Outlook on the web origins, only on these paths; every other page keeps `frame-ancestors 'none'`. They read nothing from the store and accept no input but the item Outlook gives them.

### D6 The email text, as an option (added after the first release, on a user's ask)
The command reads the message's plain text (`body.getAsync(Text)`, cut to 16 KB, the capture screen's own limit) and opens `/outlook/open.html?<the same query>` instead of `/share`. That page tells the command it is ready (`messageParent('ready')`); the command answers with the text through `messageChild` (DialogApi 1.2) to this server's origin only; the page stores it in the window's `sessionStorage` and goes on to `/share`, which reads it once and removes it. The text never travels in an address, so it reaches no server log, history or proxy, and is not limited by URL length. Without DialogApi 1.2 the page goes on after 3 s without the text. The capture screen shows **Add the email text** only when a text arrived; it is off until the person turns it on, and the device remembers the choice (`opentodo.share.outlookBody`). Attachments stay out.

## Data model

None: the task and its `email` origin already exist.

## Size and memory

No dependency. Two small HTML files and two scripts (about 4 KB), seven PNG icons (16 to 128 px, about 12 KB), one template. No change to the web bundle beyond a few lines in `share.ts` and one Settings row.

## Interface

No new screen: one row, **Outlook**, in Settings → Capture → Bookmarklet and extension (Download, How to install) and the existing capture screen; no chrome, property, sidebar destination, scroll region or shortcut added, so within the interface budget. Proposal shown to the maintainer as a page with two variants (https://claude.ai/artifact/TndiWUKHneaKA3BN2grKrt), not as workbench stories since neither adds a screen of the app; the maintainer went ahead with A (capture screen) on 2026-12-27. Patterns: the existing settings row (docs/design-patterns.md).

## Risks

- Outlook mobile may not show a sideloaded add-in; documented as "where Outlook allows it" until tested on a device.
- An organisation can block custom add-ins; the admin path (Integrated apps) covers it.
- Microsoft changes add-in rules often (Add from URL removed, CDN moved); the manifest and the CDN address live in one place each.
