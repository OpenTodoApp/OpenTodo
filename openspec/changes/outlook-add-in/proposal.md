# Proposal

## Why

People who live in Outlook want to turn a message into a task where they read it. Today that means forwarding it to the Email to Task address (no link back, not one click), the browser extension (Outlook on the web only), or a macro of their own against the API, which a person told us they wrote because nothing else covered the Outlook desktop app. TickTick and Todoist both offer an Outlook add-in. GitHub issue #3719; the older #2672 was closed as not planned because a store add-in does not fit a self-hosted server. A per-server add-in does.

## What Changes

- **Each server offers its own Outlook add-in.** **Settings → Capture → Bookmarklet and extension** offers **Outlook**: a manifest file made for this server's address, to add in Outlook (*Add-ins → My add-ins → Add a custom add-in → Add from file*) or for a Microsoft 365 admin to deploy. Nothing is listed in Microsoft's store and no central OpenTodo service exists.
- **Add to OpenTodo on an open message.** The add-in puts one button on a message being read in Outlook on the web, new and classic Outlook on Windows, Outlook on Mac and, where Outlook allows a custom add-in there, Outlook on iOS and Android. It opens this server's capture screen (`/share`) in an Outlook window, filled with the subject as the line, "From: " and the sender as the description, and the message's Outlook link. The person saves it as any shared page.
- **The message link becomes an Outlook origin.** The capture screen recognises an Outlook message link (as the extension's Quick save already does) and saves it as the `email` origin with provider `outlook`, so the task shows the **Outlook** chip and `origin: outlook` finds it.
- **The message's text is optional**: off by default, added by a switch on the capture screen that each device remembers (D6). Attachments are never read.

Not **BREAKING**: no new op field, entity, mandatory env var or dependency. Two new routes (the manifest, signed in; the add-in's command page and icons, public and static, with a reason). The command page loads Microsoft's `office.js` from Microsoft's CDN, as Outlook requires; it runs only inside Outlook, and the server itself contacts no one.

Out of scope: the side pane with its own quick-add line (variant B of the proposal, kept for later if asked), reading attachments, composing or calendar items, a store listing, Gmail.

Roadmap: none; ROADMAP.md stays as it is (maintainer, 2026-12-22). Asked for directly by the maintainer on 2026-12-27.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `share-capture`: new requirements "Outlook add-in" and "Outlook add-in download"; "Capture screen" recognises an Outlook message link.

## Impact

- Server: `internal/httpapi` (two routes, their CSP), a manifest template, the add-in's icons rendered from the brand mark by `scripts/brand-icons.mjs`.
- Web: an Outlook row in Settings → Capture → Bookmarklet and extension; `web/src/lib/share.ts` recognises Outlook message links.
- Docs: `docs/outlook.md` (install, use, what it reads), a row in `docs/capture.md`, `docs/api.md`; SECURITY.md (a public page with a wider frame-ancestors and a third-party script, both only on that page).
