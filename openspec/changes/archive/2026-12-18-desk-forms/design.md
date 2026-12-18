# Design: service desks and request forms

## Context

Phase 1 of the client portal (#2501). It reuses:

- **task pages** (`task-pages`): a guest page per task, secret link, guest replies as comments with `guest_name` and `page_id`, attribution, limits;
- **public links** (`public-links`): revocable tokens, use-time checks, reserved `public:` devices, noindex and no-referrer, rate limits;
- **custom fields**, **outgoing email** and **billing** (#2492).

What is new: a desk flag, the request status, a requester, a form entity, a public submit route, comment visibility, and three email kinds.

## Decisions

### D1 Data model

| Entity | Field or table | Kind | Content | Notes |
| --- | --- | --- | --- | --- |
| `project` | `desk` | bool | no | desk mode; owner and admins write it |
| `task` | `request_status` | string | no | `""` (not a request), `new`, `open`, `waiting`, `resolved`, `closed`; unknown reads as open and is kept |
| `task` | `requester` | `{name, email}` whole value | yes | set when the request is created; REST may correct or clear it (what a request page hides is keyed on the page, D6; another address revokes the page, D8) |
| `comment` | `visibility` | string | no | `""` (internal on a request, ordinary elsewhere) or `public` |
| `form` (new) | `project_id`, `name`, `fields` (JSON), `presets` (JSON), `confirmation`, `redirect_url`, `origins`, `attachments`, `confirm_email`, `position`, `created_at`, `deleted_at` | | name, fields, confirmation: yes | lives in its desk's sharing scope like a section; `project_id` never changes |
| server table `form_links` | form id, token hash, created by, created at, revoked at | | | like `public_links`, never an op |
| server table `request_pages` | task page id | | | marks a request's page, which does not count toward the publisher's 100 active pages |
| server table `form_pending` | token hash, link id, form id, creator, payload, bytes, expires at, claimed at | | | submissions waiting for email confirmation, 24 hours; their files are already stored and count toward a budget of unconfirmed files per form and per creator, not the creator's quota |
| server table `request_page_mail` | task page id, proven address, language | | | only for a request whose requester confirmed their address: the one address its emails go to, and the requester's language; deleted when the page is revoked |
| server table `request_page_links` | secret hash, task page id | | | a page secret minted for each reply or resolved email, stored as a hash, opening the request page like its own; deleted when the page is revoked |

`requester` and the form's text are content, so they are encrypted on an encrypted account. Desks are refused there anyway (D7), so the content marking only keeps an encrypted account consistent if a form ever reaches it.

Rejected: a separate `request` entity. A request *is* a task. Assignees, fields, routines, time tracking, billing, filters and the agent tools work on it unchanged.

### D2 Status

A fixed set, because shared meaning matters more than flexibility: the email copy, the requester's page and later service levels all read it.

- A form submission writes `new`.
- An agent's first public reply moves `new` to `open`.
- The requester's reply moves `waiting` to `open`, and moves `resolved` to `open` within 14 days.
- Completing a request writes `resolved`; reopening it writes `open`.
- `closed` is set by hand.

All transitions are ordinary ops: the server's for guest replies, the device's for team actions. The desk's board shows the status as a column choice next to sections; sections stay the team's own grouping.

### D3 Forms

**`fields`** is a JSON array of entries:

```
{key, target, label, help, required, kind}
```

- `target` is a task field: `title`, `description`, `priority`, `due`, `deadline`, or `field:<definition-id>`.
- `kind` follows the target.
- `title` is required, and at most 20 fields are allowed.

The requester's name and email are fixed fields of every form. The name is 1 to 40 characters, the most a reply on the request page carries as its guest name, so a requester can always answer. A field's `key` can't be `name`, `email`, `website` (the honeypot) or `stamp` (the signed load time), which the submit route reads itself.

**`presets`** can set labels, a section, an assignee, a priority and billable.

**The builder** is a dialog in the desk's settings: an ordered list with drag and keyboard reordering, and a live preview of the public page. Up to 20 forms per desk.

### D4 Publishing

- `POST /api/v1/forms/{id}/link` (desk owner and admins) creates a link and shows its token once; `DELETE` revokes it.
- `/f/<token>` serves the form page: the task page document (`t.html`), whose script draws the form (its own lazy chunk), not indexed, no referrer, never stored.
- `/f/<token>?embed=1` serves the same page without chrome, with `Content-Security-Policy: frame-ancestors <origins>` from the form. With no origins it can't be embedded.
- Every other page keeps `frame-ancestors 'none'`.
- An origin reaches the header only as `http(s)://host[:port]` (lower-case letters, digits, dots and hyphens; no path, query, wildcard or keyword), at most 20; anything else is dropped, so a stored origin can never add a CSP directive. An unusable link, embedded or not, is never framable.
- The QR code is drawn on the device from the link (a small encoder, lazy loaded). The server keeps no image.
- Prefill: query parameters named by field `key` fill the form and stay editable.
- Creating, replacing and revoking a link are audit events (`form_link.created`, `form_link.revoked`) with ids only, like task pages and public links.

**Who changes a published form (decision for the maintainer to confirm).** Editors edit a desk's forms, but a link is published by the owner or an admin, and some fields decide what that link does with a stranger: `redirect_url` (where a visitor goes after sending), `origins` (which sites may frame the form) `presets` (the labels, section, assignee, priority and billing of every request) and `attachments` (whether strangers may upload files into the desk). Only the owner and admins write those four, on every form, through `CanWrite`; editors keep the name, fields, confirmation and order.

- Chosen over "only on a form with a live link": the role table is the same on every device and offline, while link state is server-side and a device can't see it. A draft form's redirect, origins, presets and uploads are set by whoever will publish it anyway.
- Rejected: revoking the link when one of these changes. A visitor holding a printed QR code would lose the form because of a harmless edit, and the person who changed it would not see why.

### D5 Submission and abuse protection

`POST /api/v1/forms/{token}/submit` is multipart: the fields, at most 3 attachments of at most 10 MB each, PDF, images except SVG and office documents. No authentication; the policy is `public("request forms")`.

Checks:
- a rate limit of 10 submissions per hour per IP and form, and the form's own daily cap (default 200), which counts only the requests the form created: a refused, expired or bot submission never uses it up, so a script can't close a form for the day. A submission reserves its slot in one step, before the stamp, the honeypot or the fields are checked, and gives it back when no request comes of it (a forged or expired stamp, a bot, a validation error, a refused write). Checking first and charging after the write let concurrent submissions all pass the check and overrun the cap; a reservation can't;
- per-address limits read the client address from `X-Forwarded-For` only when the peer is in `OPENTODO_TRUSTED_PROXIES`; set wrong, every visitor shares the proxy's address or a client picks its own;
- every public form route is limited to 120 requests a minute per address, and to 20 times that per link, so one address can't make a form unavailable to everyone else;
- a honeypot field must be empty;
- the page's signed load time must be at least 3 seconds old.

A failing check answers the same success page without creating anything: no signal to a bot. Validation errors (a missing field or a bad email address) answer 400 with the field.

Files: at most 3, each at most 10 MB or the server's per-file limit when smaller, only while the form's `attachments` and the server's attachment switch are on. The type is read from the extension against an allow-list (PDF, PNG, JPEG, GIF, WebP, OOXML, ODF and the old Office formats) and checked against the file's first bytes; the stored type is the allow-list's, never the browser's. A file's name is stored without control and format characters (the bidirectional overrides, isolates and marks among them), so "invoice<U+202E>gnp.pdf" can't read as another name. The files count toward the link creator's attachment quota and are written in the request's batch, `uploaded_at` by the server device. A multipart body holds at most the form's fields, its files and 10 more parts, so empty parts can't keep the reader busy. Its values come before its files: when the first file part arrives, the stamp must already be fresh (`400 form_expired` otherwise), a filled honeypot or a too-fast submission is a bot whose files are never read (it gets the usual success), and a form whose daily cap is full answers `429` before a byte of a file is written to `<data>/tmp`. At most 8 submissions stream files at once on a server; another answers `429 rate_limited`. Rejected: reading the whole body first (up to about 30 MB to disk for every stale, bot or capped submission).

With `confirm_email` on, the submission is stored in `form_pending` (its files already stored) and a `request_confirm` message is mailed with the link `/f/confirm#<secret>` and nothing the visitor sent: not what they wrote, not the address it goes to, not even the form link's token. The secret stays in the fragment, out of server logs. The confirmation page (task 3.5) shows a "Confirm" button and posts the secret to `POST /api/v1/forms/confirm` `{secret}` only when it is pressed, never on load, so a mail client's link scanner (one that runs scripts included) confirms nothing and causes no `request_received`. The route finds the form from the secret: `form_pending.link_id` names the link, which must still be active (by id, not revoked) and usable (the use-time checks of D4), else `404 form_invalid`. It runs the address limit and checks the sign-in limiter before the claim, like every public form route. Rejected: keeping the form's token in the link, built from the path as its lookup read it: it was safe, but it put text from the request into the message, which a static analysis can't tell from an injection, and the token isn't needed. Only that creates the request, once: the confirmation is claimed in one step, so two clicks at once make one request; a used, expired or unknown secret answers `404 confirmation_invalid`. An address that used up its sign-in attempts gets `429` before the secret is even tried, so a right guess teaches it nothing (the embed view's origins likewise). The daily cap is reserved at confirmation, not at submission. Without outgoing email (or `OPENTODO_BASE_URL`) such a form answers `409 confirmation_unavailable`. A form's visitors cause at most 20 messages an hour (confirmations and received messages), one client address at most 5 confirmations an hour across all forms (so a handful of addresses can't fill an owner's window), and outgoing email's own request limits (D8) bound all forms together.

Unconfirmed files are strangers' until a confirmation: they count against their own budget, 60 MB per form and 200 MB across the link creator's forms, never the creator's attachment quota, which strangers could otherwise fill for a day. Over the budget a submission with files answers `409 form_unavailable`; one without files still goes through. At confirmation the files join the quota (`409 form_unavailable` over it, and the confirmation can be opened again). Rejected: keeping no files before confirmation, which would make confirmation and attachments exclusive.

Expired submissions are swept when forms are submitted or confirmed, with the files of those nobody claimed. A claimed one may already be a request that owns its files, so the sweep leaves them; when its confirmation then fails, the confirm route finds its row gone and removes them, and anything a crash leaves is an orphan the attachment sweep removes after 7 days (it runs with the Trash retention, on by default). Deleting an account deletes its pending rows (foreign key) and then their files.

Otherwise the task is created at once through `ApplyStrict`, with:
- device `form:<form-id>`, which reserves the prefix like `public:`;
- authorship by the form's creator;
- origin `{kind: "form", title: <form name>}`.

Its request page (D6) is published in the same step. Attachments are stored through `internal/blobs` as the task's attachments.

### D6 Request pages and comment visibility

A request's task page is a task page with reply rights, label "Request", no expiry, and these differences:

- It shows the request status in words, the requester's original description, and **only comments whose `visibility` is `public`**. The team's subtasks, files, links and place stay off it, and it is never served from an encrypted snapshot (the server could not filter one).
- A guest's reply is written with `visibility: "public"`, and the guest name is the requester's name, not typed.
- Revoking it is possible as for any page; a new one can be sent. A task has one page, so publishing an ordinary page on a request replaces the requester's page and its link stops working.
- What makes a page a request page is the page: `request_pages` marks it when it is published, and the page lookup reads that mark. The task's live state is not trusted: a member who clears or replaces the requester (allowed, D1) does not turn the page into an ordinary one that shows internal notes, subtasks, files and links. Any page of a task with a requester is served the same way, so it fails closed both ways.

In the app, on a request:
- the composer offers **Internal note** (the default) and **Reply to requester**;
- a public reply is marked "Sent to the requester" in the thread;
- an internal comment can't be made public after the fact, so nothing is sent by accident; the agent replies again instead.

The server filters by visibility on every read path a requester reaches: the page snapshot, the emails, and the encrypted-page import (unreachable in practice, D7). Each gets a test.

Rejected: filtering in the browser. The requester's page is served by the server, and the filter must hold for any client.

### D7 Encryption, the switch and the demo

- `desks.enabled` is an owner switch (`settings.Switch`), off by default, under Settings → Server.
- Turning a project into a desk needs the switch, outgoing email or a fallback (D8), and an account without end-to-end encryption. Otherwise the project menu item says why, and REST answers `409 desk_unavailable` with a reason.
- On the demo instance, form links and submissions are `.demoDenied()`.

### D8 Emails

Four kinds are added to outgoing email:
- `request_confirm`: the confirmation link of a submission (D5), without content;
- `request_received`: a fixed subject, the request's title in its text and the page link (a stranger who typed someone else's address can only get it sent once that person confirms, and then the title isn't in their inbox list);
- `request_reply`: the public reply's text and the page link;
- `request_resolved`: the title and the page link.

Each is sent in the language of the browser that submitted the form and carries the server's public origin. These are the only messages with task content, and they carry only what the requester's page already shows.

**Only to a proven address.** The server never mails text a stranger or a member wrote to an address nobody proved: it would be a relay for spam and phishing under the server's own name. So:

- `request_confirm` goes to the typed address but carries nothing the visitor sent: a fixed subject, the link and its expiry (not even the recipient's address, which the server would only echo back).
- Confirming proves the address. Only then does the request get a `request_page_mail` row naming that address, and only then are `request_received`, `request_reply` and `request_resolved` sent, each only to that address and only while the task's current `requester.email` still equals it.
- A form without `confirm_email` takes any address, so its requests are never mailed: the confirmation screen shows the page link once, with "Keep this link", as without outgoing email. **`confirm_email` is therefore the form's email switch**: a desk that wants its requesters kept informed by email turns it on, and the form builder should default it on when the server can send mail. Rejected: a content-free "received" receipt with a generic subject for unconfirmed forms (it would still let anyone make the server mail any address, and the page link on screen already serves as the receipt); requiring `confirm_email` on every form while mail is configured (a kiosk or intranet form without email is a valid use).
- Changing a request's `requester` to another address (anyone but the form's own write; clearing it keeps the page, D6) revokes its request page in the observer, so the new address gets neither mail nor the old link. The team can publish a page again and hand its link over by hand; it is never mailed.

**Sending.** `request_received` is sent when a confirmed request is created; the reply and resolved messages come from the sync observer, whatever wrote the change (a device or REST): a comment not written through the page that became public (a restated visibility sends nothing), and a status that became `resolved`. They are sent in the background and only while the request's page is live. Changes from the importer's device (`import`: an import, the restore of an own export, their undo) mail nothing: they replay history, whose messages went out, if at all, when it happened; a requester they repoint still revokes the page.

**Links.** A page's secret is stored only as a hash. Each reply or resolved message carries a secret minted for it in `request_page_links` (hash only), which opens the page like its own until the page is revoked; no plaintext secret is kept. Rejected: an HMAC of the page id with a server key, which needs a key outside the database and can't be revoked one by one.

**Limits.** Per address and kind, as every message (5 an hour); and, because strangers cause them, the request kinds have their own windows in outgoing email: 40 an hour on the server and 20 an hour across one desk owner's desks. They neither count towards nor wait for the server's 100 an hour of sign-up, password and invitation messages, so no desk can starve those. The kinds strangers cause (`request_confirm`, `request_received`) and the kinds the team's work causes (`request_reply`, `request_resolved`) have separate windows of those sizes: in one shared window, two addresses submitting confirmations could use up an owner's hour and the team's replies would go unsent. A message a limit refuses is recorded as `email.failed` with `rate_limited` in the audit log, which the server owner reads; the request itself carries no mark (rejected for now: a field on the request would be a schema change for a rare case).

**Agents.** The agent tools never write a public reply (`add_comment` is an internal note), a request's status (resolved mails the title), or a request's title or description (shown live on the page and mailed): text a stranger typed into a form could otherwise steer an assistant into publishing the team's notes to that stranger. `update_tasks` refuses them with a clear error.

## Data model impact

- Additive op fields on `project`, `task` and `comment`, and one new entity `form`. No field is renamed.
- Server tables: `form_links` and `request_pages` (0080), `form_pending`, `request_page_mail` and `request_page_links` (0081).
- The export carries forms and the new fields; `form_links` and `form_pending` stay out of the export, as public links do.

## Size impact

- No server dependency.
- On the web: a small QR encoder (about 5 KB gzip) loaded only by the share dialog, and the form page as its own entry chunk outside the app's first load.
- Runtime memory is unchanged except for the rate limiter's windows.

## Interface budget

- The task row gains the request status as one property, only on desk tasks, counted within the existing limit of 7.
- No new sidebar destination, and no chrome above lists.
- The desk's settings are a dialog from the project menu ("Desk…").
- Keyboard: the composer's two modes are a segmented control reachable with Tab. No new global shortcut.

## Risks

- **An internal note leaking to a requester.** Default internal, a server-side filter on every requester path, tests per path, and no "make public" after the fact.
- **Spam through public forms.** Rate limits, the honeypot, the minimum fill time, optional email confirmation, the daily cap per form, and revocable links.
- **Abuse of attachment uploads.** Size and type allow-list, served only as downloads with `nosniff`, quota counted to the desk owner once confirmed, a separate budget for unconfirmed files.
- **The server as a mail relay** (a submitted or edited address that isn't the requester's). Only `request_confirm`, without content, goes to an unproven address; everything with content goes only to the confirmed address while the request still has it, within limits apart from security mail.
- **Prompt injection through a request.** Agents can't change what the requester sees or is mailed (D8).
- **Strangers silencing the team's mail.** Confirmations are caused by whoever submits; in one window with the team's replies, two addresses could use up a desk owner's hour. Visitor-caused and team-caused request kinds have separate windows, one address causes at most 5 confirmations an hour across all forms, and a refused message is audited (`email.failed`, `rate_limited`).
- **A stranger's title in a victim's inbox.** A stranger can type someone else's address; that person gets only the content-free confirmation. If they (or a link scanner) open it, `request_received` follows with the stranger's title in its text, never its subject. The confirmation page confirms only on a button press, never on load (task 3.5), so a scanner confirms nothing.
- **Filling the unconfirmed-files budget (accepted).** Strangers can fill a form's 60 MB budget (200 MB per link creator) with unconfirmed files for up to 24 hours; while it is full, submissions with files are refused and those without still go through. The per-address limits, the daily cap and the confirmation limit per address slow this down; a desk under attack can revoke and replace the link, which ends nothing already pending but stops new uploads. Accepted: the alternative, no files before confirmation, makes confirmation and attachments exclusive (D5).
- **Disk and connections held by uploads.** Files are read only after the text parts passed the stamp, honeypot and daily cap checks, and at most 8 submissions stream files at once.
- **Disguised file names.** Control, format and bidirectional characters are stripped from stored names.
- **Replayed history mailing again.** Changes from the importer's device mail nothing.
- **Email content injection.** Nothing a client sent reaches a message unchecked: the confirmation link carries only the origin and a server-made secret, the confirmation no address, the language is the listed entry the `Accept-Language` header picked, and titles and replies are only in messages to a proven address, with header values on one line.
