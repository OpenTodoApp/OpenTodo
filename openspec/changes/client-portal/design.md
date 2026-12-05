# Design: client accounts and the portal

## Context

This is phase 2 of the client portal (#2501), on top of phase 1 (`desk-forms`). Phase 1 already provides:

- desk mode (`project.desk`);
- requests: tasks with a `requester`, and `request_status`;
- forms and their public links (`/f/<token>`, `POST /api/v1/forms/{token}/submit`, `internal/httpapi/forms.go`, `internal/auth/formlinks.go`);
- request pages, served only by the server and keyed on `request_pages` (`taskpages_public.go`);
- `comment.visibility`, the server filter that keeps internal notes from every requester path, and the request status rules (desk-forms D2).

Phase 2 adds people who sign in. That is a new kind of credential on a server whose whole security model assumes that every credential belongs to a workspace member. Security therefore drives this design: a client must not reach anything a member reaches, and a mistake anywhere else in the code must fail closed for them.

Threats this design answers:

1. A client credential used on an app route: sync, the op log, REST collections, export, MCP, CalDAV, WebSocket or SSE, attachments, the assistant, Settings.
2. A client reading another client's request, or a request of a desk they no longer may use.
3. A client reading internal data of their own request: internal notes, labels, fields, time, billing, subtasks, files and links the team didn't make public, or the timing of internal work.
4. A member's credential used on portal routes to act as a client.
5. Account takeover: password guessing, invitation and reset link theft, session fixation, and cross-site writes.
6. Abuse: invitation spam to third parties, upload abuse, request floods, a demo instance turned into a mail relay.

## Decisions

### D1 A client is not an account

**Options:**

- **(A) A `users` row with `role = 'client'`.** This is how #2498 words it.
- **(B) Separate tables.** `clients`, `client_sessions` and the rest; "client" is a role in the product and in the route policy, not in `users`. *Recommended.*

**Why B:**

`users` is read by dozens of paths that assume a member:
- sign-in, the app sign-in exchange, passkeys and the second factor;
- MCP OAuth, CalDAV app passwords and API tokens;
- the user list and seat counts;
- the share, assignee and mention pickers;
- workspace creation on first sign-in, OIDC just-in-time provisioning;
- owner transfer, the audit actor, backups and the CLI.

With (A), each of those paths needs a new `role != 'client'` check. The first one forgotten fails **open**: a client gets a workspace, signs in to the app, gets mentioned, or appears in a picker.

With (B), none of those paths can see a client, because they don't read the client tables. A client's email and password are checked only by the portal's own sign-in. A forgotten check therefore fails **closed**: the client gets 401.

**Costs of B:**

- Some code is duplicated: password storage, sessions and reset links. It reuses `internal/auth`'s password hashing, policy, lockout windows and link primitives rather than copying them.
- A person can be both a member and a client with the same address. They then have two separate identities (open question 11).

In the interface and the docs, a client is still "the client role". The route policy kind is named `portal`.

### D2 The portal credential (the client scope)

#### Session

- `POST /api/v1/portal/auth/sign-in` sets the cookie `opentodo_portal`. Its secret uses its own prefix (`otc_`) and only its hash is stored, in `client_sessions`.
- The cookie has the same attributes as the account session cookie (HttpOnly, SameSite=Lax, Secure by the same rule) and the same configured lifetime.
- Signing in rotates the secret, so a fixated cookie is useless.
- A password change or reset, deactivation, deletion and erasure revoke every session of that client.

**No bearer tokens** for clients in this phase (open question 3). A portal route answers 401 to a request with an `Authorization` header, so a portal secret pasted as a bearer token never works anywhere.

#### Policy

`httpx.Kind` gains `KindPortal`, registered through `routes.handle` like every route.

- `routes.handler` wraps a portal route in `requirePortal` instead of `requireAuth`.
- `requirePortal` reads only `opentodo_portal`. It then checks, in order:
  1. the `portal.enabled` switch (404 `not_found` when off, so a server doesn't advertise a disabled portal);
  2. the client is active;
  3. the same-origin rule for writes (`cookieWriteAllowed`).
- It puts the client, never a `*auth.User`, on the context. `userFrom` returns nil on a portal route, so a handler written for members fails closed.
- `requireAuth` is unchanged. It never reads `opentodo_portal`, and a portal secret sent as a bearer or session value finds no row in the account tables. Every non-portal route therefore answers a client with 401.

#### Registration rules

`policy_test.go` enforces these:

- a `KindPortal` route's pattern starts with `/api/v1/portal/`;
- every route under `/api/v1/portal/` is either `KindPortal`, or public with a reason (sign-in, invitation preview and acceptance, reset, sign-up from a request);
- every one of these routes is `.DemoDenied()`;
- the page `/portal` (and `/portal/*`) is served like the form page: a static entry without data.

#### Separation tests

These tests are the acceptance criterion of #2498. Both walk the router's own table, so a route added later is covered without editing them.

- `TestPortalCredentialRefusedOutsidePortal` walks every route in the router's table that is neither `KindPortal` nor public. It calls each route, with sample path values, three ways:
  - with a live portal cookie;
  - with the portal secret as `Authorization: Bearer`;
  - with the portal secret as the account session cookie.

  Each call must answer 401, or 403 `demo_restricted` on a demo instance, and must change nothing. It also covers the non-mux entry points: WebSocket and SSE upgrades, CalDAV and `.well-known`, MCP and its OAuth endpoints, the app sign-in exchange, attachments and avatars.
- `TestAccountCredentialRefusedOnPortal` walks every `KindPortal` route with a member session, a full token, an admin token and an app token. Each must answer 401.
- Public routes ignore a portal cookie. One test per public route family (form, task page, public link) checks that the answer is the same with and without it.

### D3 Which requests a client sees

There are two server tables. Neither is ever an op, following the rule that membership is never an op:

- `client_desks(client_id, project_id, granted_by, granted_at)`: the desks a client may use.
- `client_requests(task_id, client_id, linked_at, how)`: the requests that are theirs. `how` is `portal`, `form_confirmed`, `signup` or `admin`.

A link is written only by the server, in five places:
1. a portal submission;
2. a confirmed form submission from the client's address to a desk they may use;
3. the sign-up from a request (D7);
4. the claim of earlier requests when an invitation is accepted (D7);
5. an admin linking or unlinking a request in Settings → Clients.

A member can't link a task to a client through sync. Changing `requester` never changes who sees a request.

A request is in a client's portal only while **all** of these hold, checked on every read:

- a `client_requests` row links it to the client;
- the task exists, isn't deleted, and still carries a requester;
- its project is still a desk;
- the client still has a `client_desks` row for that project;
- the desk's owning account has no end-to-end encryption.

Anything else answers 404 `not_found`, the same for "not yours" and "doesn't exist". Moving a request to another project, revoking the grant, turning desk mode off or deleting the task hides it.

### D4 What a client sees of a request

The portal builds its response from an allow-list in one function, `portalRequestView`. The request page already uses this pattern with `pageTaskFields`. Nothing is copied from the task by default, so a field added later stays internal.

| Shown | Source |
| --- | --- |
| id | the task id |
| title, description | live task fields, as the request page shows them (open question 6) |
| status | `request_status` in words; unknown reads as open |
| created | `created_at` |
| last update | the latest of: creation, a public comment, a public file, a change of `request_status` or `completed_at` |
| desk and form | the desk's name and the form's name |
| conversation | public comments only, oldest first, with the member's display name or the client's or guest's name; edited and deleted public comments as the request page shows them |
| files | attachments with `visibility: public`, or on a public comment; metadata, plus a download through the portal |

Everything else is never sent, including:
- labels, section, assignee, priority, custom fields, estimates, time entries and billing;
- due, deadline, start and recurrence (open question 5);
- subtasks, link attachments, place, history and reactions;
- the requester's email, other requesters and other clients.

**Last update** is computed from the op log's field timestamps of those fields only. An internal note or a relabel doesn't move it, so a client can't watch the team's internal activity through it.

**Files** are served by `GET /api/v1/portal/requests/{id}/files/{fileId}`. The route checks D3 and the visibility rule on every call, and answers with `Content-Disposition: attachment`, `nosniff` and the stored type from the upload allow-list. An attachment of an encrypted account never reaches this route (D3).

**Tests.** Each read path a client reaches gets a test that an internal note, an internal file, a label and a custom field never appear in it. The paths are: the list, the request view, the file route, the emails and the export.

### D5 What a client writes

All client writes are ops through `ApplyStrict`. The author is the desk's owning account, as phase 1's form submissions are authored by the link's creator. The device is `portal:<client-id>`, a reserved prefix: devices can't write it through `/api/v1/sync`, and history labels it "Client portal · <name>".

| Action | Route | Ops |
| --- | --- | --- |
| Open a request | `POST /api/v1/portal/requests` (form id, fields, at most 3 files) | as a form submission (desk-forms D5), with the client's name and email as requester (not typed), origin `form`, status `new`; then a `client_requests` row with `how = portal`. No request page is published: the portal replaces it. |
| Reply | `POST /api/v1/portal/requests/{id}/replies` (text, at most 3 files) | a comment with `visibility: public`, `guest_name` = the client's name, and attachments with `comment_id` and `visibility: public`; the status moves as for a requester's reply (desk-forms D2) |
| Close | `POST /api/v1/portal/requests/{id}/close` | `request_status: closed`, and `completed_at` if open; reopening is a reply within 14 days, as phase 1 allows |

**Which forms the portal offers.** Forms with `form.portal = true` in desks the client may use. The new additive field is written only by the desk's owner and admins, like a form's other publishing fields (desk-forms D4). A form doesn't need a public link to be in the portal, so a desk can be portal-only.

**What the server enforces:**

- The same field validation, presets and size limits as the public submission.
- The honeypot and minimum fill time are skipped: the client is signed in.
- The form's daily cap counts portal requests too, with the same reserve-then-release rule.
- Files: at most 3 per write, 10 MB each, the phase 1 type allow-list. They are stored through `internal/blobs` and count toward the desk owner's quota.

**Offline and convergence:**

- The portal is online only and writes nothing locally.
- Its ops reach members' devices on their next sync, and converge by last-writer-wins with the team's concurrent edits. For example, a client closing while an agent sets `waiting` ends with one of the two on every device.

### D6 Managing clients

Settings → Clients is a section for the server owner and admins (open question 2 asks about desk owners). Its routes are under `/api/v1/clients` and `/api/v1/client-invitations`, and their policy is `adminsOnly("manage clients").Credential().DemoDenied()`, with `.Sensitive()` on the writes, as user administration has. They accept a session or an `admin` token and refuse `full`, `read`, `agent` and `app` tokens.

| Route | What it does |
| --- | --- |
| `GET /api/v1/clients` | list: name, email, status, desks, last seen (a day, as the "Coarse last-use times" rule), pending invitations |
| `POST /api/v1/client-invitations` | invite one or many addresses (at most 100, deduplicated), each with the desks it grants; mailed, or one link per address shown once when outgoing email is off |
| `POST /api/v1/client-invitations/{id}/resend`, `DELETE …/{id}` | resend (a new secret, the old link dies) or revoke |
| `PATCH /api/v1/clients/{id}` | name, desks (grant and revoke), deactivate and reactivate |
| `POST /api/v1/clients/{id}/password-reset` | mail a reset link, or show it once |
| `DELETE /api/v1/clients/{id}` | delete the client: sessions, invitations, grants and links go; the requests stay as the team's tasks, with their requester |
| `POST /api/v1/clients/{id}/erase` | delete, then replace the requester's name and email on their requests, and `guest_name` on their replies, with "Former client" through ops; comment bodies stay as the team's record (open question 10) |
| `GET /api/v1/clients/{id}/export` | the client's account fields and the portal view (D4) of each of their requests, as JSON |
| `POST`, `DELETE /api/v1/clients/{id}/requests/{taskId}` | link or unlink a request by hand (the task must be a request in a desk the client may use) |

**Invitations:**

- An invitation is valid for 7 days and is single use. Only a hash of its secret is stored.
- Accepting at `/portal/accept/<token>` sets a name and a password, then signs in.
- Inviting an address that is already a client adds the desks to that client instead, and mails nothing new.

**Recent sign-in.** Every write, and the export, needs a session that re-authenticated recently (`Sensitive()`), because they create credentials, destroy data or hand it out.

**Clients are not accounts:**

- They don't appear in the user list, seat counts, any member picker, mentions, assignees or sharing.
- They don't count toward anything a tenant or the owner limits by accounts (#2501 open decision 1: they don't count).

### D7 Accounts from requests and earlier requests

**`project.portal_signup`** is an additive bool, off by default, that only owners and admins write. It is set in the desk's dialog and needs `portal.enabled`. When it is on, a request page of that desk shows **Get a portal account**. That calls `POST /api/v1/portal/signup` with the page secret. The route is public, with the reason "the request page's secret is the credential", rate limited and `.DemoDenied()`. It mails a `client_signup` link to the request's requester address. Nothing is created until the link is opened, so the person holding the page can't create an account for an address they don't control. The page answers the same whether or not a message was sent.

**Opening the sign-up link** creates the client, grants that desk and links that request (`how = signup`). An address that is already a client gets the grant and the link instead.

**Earlier anonymous requests.** When a client's address is proven (an accepted invitation or a sign-up link), the server links the client's earlier requests in the desks they may use whose requester email equals that address. This is the claim, and it is a reasonable rule because the request emails of those requests already went to that address.

It never links on the email of an unconfirmed form submission: anyone can type someone else's address there (open question 7). Such a submission stays an anonymous request with its page.

### D8 Emails

The three new kinds go through `internal/mail`'s existing path, with its limits (5 of a kind per address per hour, 100 per hour in total), languages, `Auto-Submitted` and the public origin:

| Kind | Content | Link |
| --- | --- | --- |
| `client_invitation` | the inviter's name and the server's origin, no desk or task content | `/portal/accept/<token>`, 7 days |
| `client_password_reset` | the server's origin | `/portal/reset/<token>`, 24 hours |
| `client_signup` | the server's origin | `/portal/signup/<token>`, 24 hours |

**Request emails of a linked request.** For a request linked to a client, the phase 1 kinds `request_received`, `request_reply` and `request_resolved` carry the portal link `/portal/requests/<id>` instead of the page link. They are sent only if the client's preference for that kind is on: received is off by default for portal submissions (the client just saw it), reply and resolved are on.

They go to the **client's** address, not the requester field, so a member who edits the requester can't redirect a linked request's mail.

Without outgoing email, invitations and resets are links to copy in Settings → Clients. Sign-up from requests is unavailable.

### D9 The switch, prerequisites, encryption, the demo, tenants

**Owner switch `portal.enabled`** (a `settings.Switch`, off by default) is under Settings → Server, next to `desks.enabled`. Turning it on needs `desks.enabled` and a configured public base URL. Otherwise the switch says why, and REST answers `409 portal_unavailable`. Turning it off:
- makes every portal route answer 404;
- keeps clients, sessions, grants and links, so turning it back on restores them.

**Encryption.** Desks are refused for encrypted accounts (desk-forms D7), and the portal reads only desks of accounts without encryption (D3), so it fails closed. Today an account that already owns a desk can still turn encryption on. Its requests would then turn to ciphertext the server can't filter. This change refuses that: `409 desk_owned` until desk mode is off on every project the account owns (open question 9).

**Demo.**
- Every `/api/v1/portal/*`, `/api/v1/clients*` and `/api/v1/client-invitations*` route is `.DemoDenied()`.
- `demo.go` gains one entry, "Client portal".
- The switch is fixed off on the demo.
- `TestDemoDenyListMatchesPolicy` covers the new routes.

**Tenants.** Clients live in the tenant's database like accounts. A portal cookie of one tenant answers 401 on another, as sessions do.

### D10 Audit events

The events are `client.invited`, `client.invitation_revoked`, `client.created` (with `how`: invitation or signup), `client.deactivated`, `client.reactivated`, `client.deleted`, `client.erased`, `client.exported`, `client.password_reset`, `client.desk_granted`, `client.desk_revoked`, `client.request_linked`, `client.request_unlinked`, `client.login_failed` and `client.locked`.

- **Actor:** the account that acted, or none for a client's own sign-in.
- **Details:** ids only (`client_id`, `project_id`, `task_id`, `invitation_id`), and the email address only where existing invitation events record one.
- Never recorded: a secret, a password, a name or any request content.
- A client's portal activity (replies, requests) is not an audit event, like every other task write. It shows in the task's history under the `portal:` device.

### D11 Limits

| What | Limit |
| --- | --- |
| Portal sign-in | the brute-force rules of account sign-in: 10 failures a minute per address, 10 per client in 15 minutes locks that client's password sign-in, an unknown email counted and locked the same way; uniform timing |
| Invitation, reset and sign-up link use | 10 a minute per address (the existing link window) |
| Portal reads | 120 a minute per client |
| Portal requests | 20 an hour per client, and the form's daily cap |
| Replies | 30 an hour per client |
| Uploads | 3 files of 10 MB per write; 200 MB a day per client |
| Invitations | 200 addresses an hour per inviter; at most 100 per call |
| Sign-up from a request | 3 an hour per request page, and the email limits |

The counters persist across restarts, like the existing limiters.

## Data model impact

- **Op schema (additive, `UPDATE_OP_SCHEMA=1`):**
  - `form.portal` (bool, default false, not content);
  - `project.portal_signup` (bool, default false, not content);
  - `attachment.visibility` (string, default `""`, not content, set once).
  
  `CanWrite` restricts the first two to the desk's owner and admins. No field is renamed.
- **Server tables, in one migration:** `clients`, `client_sessions`, `client_invitations`, `client_resets` (reset and sign-up links), `client_desks`, `client_requests`, and `client_prefs` as a column set on `clients`.
- **Reserved device prefix:** `portal:`.
- **Export:**
  - The account export carries the two new op fields and `attachment.visibility`.
  - The client tables stay out of the account export, as `form_links` and `request_pages` do.
  - Backups carry them, as they carry every server table.

## Size impact

- **Server:** no new dependency.
- **Web:** the portal is its own entry chunk, like the form page, outside the app's first load. It reuses the design system's components and the comment renderer, with an estimated 25 to 35 KB gzip, checked by `make bundle-budget`.
- **Runtime memory:** grows only by the limiter windows.

## Interface budget

- **The app:**
  - Settings gains one section, Clients. There is no new sidebar destination and no chrome above lists.
  - A request linked to a client shows a "Portal" mark on its existing requester chip. This adds no task property.
  - The desk's "Desk…" dialog gains two switches: per form, "In the portal"; per desk, "Offer portal accounts".
- **The portal:** its own small surface.
  - One list, one request view and one settings view.
  - One row of chrome: the desk name, "New request" and the account menu.
  - It works at 360 px without horizontal scroll, fully by keyboard, in light and dark and in the app's languages.
- **No new global shortcut.**

## Risks

- **A client credential reaching an app route.** Separate identity tables (D1), a separate cookie and prefix, a policy kind that only portal routes have, and table-walking tests in both directions (D2).
- **A client seeing another client's request.** Links are written by the server only, every read checks D3, and "not yours" and "not found" answer the same 404.
- **Internal data leaking to a client.** An allow-list view (D4), public-only conversation and files, timing limited to public changes, and a test per read path. The desk-forms filter stays the single implementation of comment visibility.
- **A member impersonating a client.** Account credentials are refused on portal routes. Changing `requester` doesn't change the link or the mail recipient (D8).
- **Invitations as a spam relay.** Only owners and admins invite, with per-inviter and email limits. The demo refuses it.
- **Personal data kept after erasure.** The op log and history keep the old requester values until compaction. The docs and the erase dialog say so plainly (open question 10).

## Open questions for the maintainer

1. **Client identity: separate tables (B) or a `users` role (A)?** Recommendation: **B** (D1). It fails closed, at the cost of some duplicated account plumbing.
2. **Who manages clients: only the server owner and admins, or also a desk's owner and admins for their own desk?** Recommendation: **owner and admins only** in phase 2. Delegation to desk owners can follow in phase 3 with organisations.
3. **Do clients get API tokens?** Recommendation: **no**, the portal is browser only. A later change can add a `portal` token scope accepted only by `KindPortal` routes.
4. **Single sign-on for clients?** Recommendation: **defer**. The configured OIDC provider is normally the team's, and its just-in-time provisioning creates accounts. Reusing it for clients risks turning staff into clients or clients into members. A client-specific provider is a later change.
5. **Dates: does the portal show due and deadline?** Recommendation: **no**. They are the team's planning, and promised dates come with service levels in phase 4. The phase 1 request page shows both today; align it in the same release.
6. **Description: live or as submitted?** The desk-forms design says the request page shows "the requester's original description", but the code serves the live description. Recommendation: **show the live description in both places**, and label the description of a desk request "Visible to the requester" in the task view, so nobody writes internal notes there.
7. **Linking unconfirmed form submissions by email?** Recommendation: **no**. Link only proven addresses (D7), because anyone can type a client's address into a public form.
8. **Accounts from requests: opt-in per desk, off by default?** Recommendation: **yes** (`project.portal_signup`).
9. **Refuse turning on end-to-end encryption for an account that owns a desk?** Recommendation: **yes** (D9). Without it, an existing desk silently stops serving its requesters and clients.
10. **What does "erase a client" remove?** Recommendation: the account and the requester's name and email on their requests and replies, keeping comment bodies as the team's record. The docs name the op-log history caveat.
11. **The same address as a member account?** Recommendation: **allow it**, as two separate identities, each with its own sign-in.
12. **Clients don't count as users or seats** (#2501 open decision 1). Recommendation: **confirm**.
13. **A second factor for clients?** Recommendation: **defer** to a later change. Brute-force limits and lockout apply from the start.
