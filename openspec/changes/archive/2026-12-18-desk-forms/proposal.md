# Service desks and request forms

## Why

Teams that do client work want clients to open requests without an account on the server, and to follow those requests and talk with the team (umbrella issue #2501, phase 1: #2497). Today the only ways in are server accounts, which expose the app and whole projects, and email capture, which is one personal address with no way for the sender to follow up. Task pages already let a guest read one task and reply without an account. Public links already give revocable, rate-limited, attributed access to one project. This change joins both into a helpdesk: a project becomes a **desk**, **request forms** turn anyone's submission into a task, and each request gets a **request page** the requester follows, with internal notes kept from them.

## What Changes

- **Desk mode** for a project (`project.desk`): owner and admins turn it on in the project menu. A desk's tasks with a requester are **requests**, with a fixed **request status** (`task.request_status`: new, open, waiting, resolved, closed). It is shown as a property and a filter term, and a client reply moves a waiting request back to open.
- **Request forms** (new synced entity `form`): several per desk, built in the desk's settings. Each field maps to a task field (title, description, priority, due, deadline) or one of the desk's custom fields, and can be required, optional or given help text. Required requester name and email, optional attachments, confirmation text, a redirect URL, and presets (label, section, assignee, priority, billable).
- **Publishing a form:** a revocable public link `/f/<token>` (noindex, no referrer), an embed snippet limited to the allowed origins of `frame-ancestors`, a QR code of the link, and prefill through `?field=value`.
- **Submitting:** `POST /api/v1/forms/{token}/submit`, with no authentication. It creates the task through `ApplyStrict` with device `form:<form-id>`, authored by the form's creator, with `origin` kind `form` and `task.requester` (`{name, email}`). Abuse protection: rate limits per IP and per form, a honeypot field, a minimum fill time, attachment limits, and optional email confirmation before the request exists.
- **Request pages:** every request is published as a task page with reply rights. The requester gets the link in a confirmation email, or on the confirmation screen when outgoing email is off. A request page shows the request's status and **only public comments**.
- **Internal and public comments** (`comment.visibility`): on a request, comments are internal unless written with **Reply to requester**. The task's comment thread marks public replies. Guest replies are public.
- **Request emails** (outgoing email): received (with the page link), public reply, resolved. Plain text and rate limited. The only messages that carry task content, and only to that request's requester.
- **Owner switch** `desks.enabled`, off by default. Desk mode is refused on an end-to-end encrypted account (the server must read requests to serve forms, pages and emails) and on the demo instance.

Not **BREAKING**: additive op fields (`project.desk`, `task.request_status`, `task.requester`, `comment.visibility`), a new additive entity `form`, new routes under existing policies, server tables for form links and pending confirmations. No new environment variable. Task pages of ordinary tasks keep showing every comment written after publishing.

Out of scope: client accounts and `/portal` (#2498), organisations, automatic assignment, reply snippets and auto-close (#2499), service levels and reports (#2500), email replies threading into requests (needs the operator mailbox of email capture; a later change), a third-party CAPTCHA (never, AGENTS.md rule 5), payment fields, file types beyond the allow-list.

ROADMAP: not on the roadmap; GitHub issues #2501 (umbrella) and #2497.

## Capabilities

### New Capabilities

- `service-desks`: desk mode, requests and their status, the owner switch, and the encryption and demo refusals.
- `request-forms`: the form entity and builder, publishing (link, embed, QR, prefill), submission and its abuse protection, confirmation.

### Modified Capabilities

- `comments`: ADDED "Internal and public comments on requests".
- `task-pages`: ADDED "Request pages".
- `outgoing-email`: MODIFIED "Message kinds and content" (the request kinds and their content rule).
- `task-management`: MODIFIED "Task origin" (the `form` kind).
