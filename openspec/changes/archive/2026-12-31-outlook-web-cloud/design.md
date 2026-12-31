# Design

## D1. Subject from the reading pane, in the same script

`recognizeMail({url, title, header})` stays pure: the subject comes from the tab title when it has one, else from `header.subject`. `HEADER_SELECTORS.outlook` gains a `subject` list, tried after the sender in the same `readMailHeader` run on the user's click:

1. `[id^="CONV_"][id$="_SUBJECT"]` — the thread's subject; the reliable one.
2. `[id$="_SUBJECT"]` — the per-message anchors (`MSG_<id>_SUBJECT`), which are empty until the message renders.
3. `[role="main"] [role="heading"][aria-level="3"]` and `[role="main"] h3` — the subject heading of the reading pane, skipping field headings ("From: …", "Van: …").
4. `[data-testid*="subject" i]` — anything a next build names a subject.

A list title ("Mail", "Inbox (3)", "Posteingang", …) is never taken as a subject, from the title or the header. The list view still returns `null` through the existing rule: its address has no `/id/`.

Rejected: reading the subject from the tab title only (the new Outlook on the web does not put it there); deriving it from the message id (a server call, and the extension makes none in this mode); a content script on the mail hosts (runs without a click, needs host permissions — `extension-v2` D5 rejected it for the same reasons).

`readMailHeader` is serialised by `scripting.executeScript`, so the field-heading pattern is inline in it; a module-level constant there fails silently (`ReferenceError` inside the `try`), covered by the reading-pane tests.

## D2. One `mailOf(ext, tab)` for the popup and the background

The popup had `mailOf`; the background's direct capture (Clip to note, the fallback when `action.openPopup` is missing, the first-run options page) never recognised a mail. `mailOf(ext, tab)` moves to `mail.js`, takes `ext` so it stays testable without a browser, and both call it. The background then composes the page with `prefill` from `popup-state.js` (already pure, no DOM at load), so "subject as the line, From: … before the text" has one implementation. A selection equal to the subject is dropped in `prefill`, for both paths.

## Data model, size, interface budget

No data model change. Extension code only: one small module stays pure and gains one function; the package size moves by a few hundred bytes. No screens.

## Privacy

Unchanged: no request, no host permission, no permission added; the manifest gains no entry. The body is never read; the reading-pane selectors read the header's subject element only.
