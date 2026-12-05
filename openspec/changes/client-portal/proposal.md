# Client portal: client accounts and the portal

## Why

Phase 1 (`desk-forms`, #2497) gives every request its own secret page. A client with many requests holds many links, can't see them in one place, and can't open a new request without finding the right form again (#2498, umbrella #2501). The team also has no say over who its clients are: anyone with a form link is a requester. Viewer membership doesn't solve this, because it exposes the whole project, internal notes included, and the full app.

This change adds **clients**: people the team invites. A client signs in to `/portal`, sees only their own requests and only what the team made public, opens new requests through the desk's forms, replies and closes requests. A client is never a workspace member and can't reach anything outside the portal and the form routes.

## What Changes

- **Client identities, separate from accounts.** A client lives in its own server tables (`clients`, `client_sessions`, `client_invitations`, `client_desks`, `client_requests`), not in `users`. The product calls it the **client role**, but no existing route, sign-in path, user list, picker or count can see a client, because none of them reads those tables. A client's email and password never sign in to the app, CalDAV, MCP or the app sign-in exchange.
- **The portal credential** (the "client token scope" of #2498): a portal session with its own cookie and its own secret prefix. Only routes declared with the new **portal** policy kind in `internal/httpapi/policy.go` accept it, and they all live under `/api/v1/portal/`. Every other route refuses it with 401, and portal routes refuse every account session and API token. A test walks the whole route table both ways. Clients get no API tokens in this phase.
- **`/portal`**, online only, built as its own entry chunk outside the app's first load. It shows:
  - my requests, with status and last update;
  - a new request, through a portal-enabled form of a desk I may use;
  - a request's public conversation and public files;
  - a reply, with files;
  - closing my request;
  - notification preferences, name, password and language;
  - an export of my data.
- **A server-built allow-list** of what a client sees of a request:
  - **Shown:** title, description, status, created and last update, public comments with their authors' display names, and public files.
  - **Never shown:** internal comments, labels, assignees, custom fields, estimates, tracked time, billing, subtasks, links, place, history, other requesters or other clients.
  - "Last update" counts public changes only, so internal work doesn't show through its timing.
- **Client writes are ops.** Opening a request, replying, attaching and closing go through `ApplyStrict` as the desk's owner, with the device `portal:<client-id>` (reserved like `form:`). They reuse the request status rules of `desk-forms`.
- **Settings → Clients**, for the server owner and admins:
  - invite by email, one at a time or as a pasted list of at most 100, with a link to copy when outgoing email is off;
  - resend and revoke invitations;
  - deactivate, reactivate, delete and send a password reset;
  - the desks each client may use, and when each client was last seen (by day);
  - export and erase a client's data.
- **Accounts from requests**, opt-in per desk. A request page offers its requester a portal account by sending a sign-up link to the requester's address. An anonymous request is linked to a client only when the address is proven: a confirmed form, a portal submission, or that sign-up link.
- **Emails** through outgoing email: `client_invitation`, `client_password_reset` and `client_signup`. The `request_*` messages of a linked request point to the portal instead of the request page and follow the client's preferences.
- **Audit events** for every client administration action, desk grant and failed client sign-in, with ids only.
- **Owner switch `portal.enabled`**, off by default. It needs `desks.enabled` and the public base URL.
  - Refused on the demo instance: every portal and client route is `.demoDenied()`, with one entry in `internal/httpapi/demo.go`.
  - Desks stay refused for end-to-end encrypted accounts. This change also refuses turning encryption on for an account that owns a desk (open question 9).
- **Additive op fields:**
  - `form.portal`: the form is offered in the portal; owners and admins write it.
  - `project.portal_signup`: accounts from requests; owners and admins write it.
  - `attachment.visibility`: `""` or `public`, set once, like `comment.visibility`.

Not **BREAKING**: additive op fields, new server tables in one migration, and new routes under a new declared policy kind. No new environment variable: the portal needs the existing public base URL, and outgoing email for anything but copied invitation links.

Out of scope:
- organisations and shared visibility, domain sign-up, automatic assignment, reply snippets and auto-close (#2499);
- service levels, ratings, reports and billing text (#2500);
- client sign-in through single sign-on (open question 4);
- a second factor or passkeys for clients;
- API tokens, MCP, CalDAV or sync for clients (never);
- live updates in the portal (it refreshes on focus);
- email replies threading into requests.

`desk-forms` must be archived first: the specs here extend its `service-desks`, `request-forms` and comment visibility, and the `outgoing-email` delta repeats its kinds.

ROADMAP: not on the roadmap. GitHub issues #2501 (umbrella) and #2498.

## Capabilities

### New Capabilities

- `client-accounts`: client identities, invitations, sign-in, sessions and passwords, desk grants, Settings → Clients, export and erasure, accounts from requests, the owner switch and its refusals, rate limits.
- `client-portal`: the portal credential and its separation from every other route, what a client sees of a request, client writes, notification preferences, the `/portal` page.

### Modified Capabilities

- `account-access`: MODIFIED "Declared route policy" (the portal kind and the two-way separation test).
- `audit-log`: ADDED "Client account events".
- `outgoing-email`: MODIFIED "Message kinds and content" (the client kinds, on top of the request kinds of `desk-forms`).
- `demo-mode`: ADDED "Client portal refused on the demo".
- `task-pages`: ADDED "Portal account offer on request pages".
- `user-administration`: ADDED "Clients are not accounts".
- `end-to-end-encryption`: ADDED "Encryption refused for an account that owns a desk".
