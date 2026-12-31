# Proposal

## Why

Microsoft moved Outlook on the web to `outlook.cloud.microsoft`. On that host the browser extension does not recognise an open message at all: the capture gets the tab's list title ("Mail - <name> - Outlook") and the page address, so the subject is lost and the task gets a plain link instead of the **Outlook** chip. Two things differ there: the host is not in `MAIL_CLIENTS`, and the tab keeps the list title with a message open, so the subject cannot come from the tab title. The server already treats the host as Outlook (`web/src/lib/share.ts`, from the `outlook-add-in` change); the extension does not.

Also, **Clip to note in OpenTodo** opens the capture screen straight from the background script, which never recognised a mail: on a message in Gmail or Outlook on the web a note clip got the tab title and no "From:" line, in any version.

GitHub issue #4110.

## What Changes

- **The new Outlook on the web is recognised**: `outlook.cloud.microsoft` joins the Outlook hosts, beside `outlook.office.com`, `outlook.office365.com` and `outlook.live.com`.
- **The subject is read from the reading pane when the tab title has none.** The new Outlook on the web keeps the list title ("Mail - <name> - Outlook") in the tab of an open message. Outlook's reading pane anchors the thread's subject on `[id^="CONV_"][id$="_SUBJECT"]` (each message `MSG_<id>_SUBJECT`) and the sender on `MSG_<id>_FROM`; those ids stay where class names are build hashes. The same `executeScript` on the click reads them, still without the message body and without any host permission.
- **Clip to note recognises a mail too**: the subject becomes the note's title and "From: …" leads the quote, as Add to OpenTodo does.
- A selection that is the subject itself (selected to right-click the message) is not repeated in the description.
- One `mailOf(ext, tab)` in `mail.js` does the script run and the recognition for the popup and the background script, instead of only the popup.

Not **BREAKING**: no new op field, entity, route, mandatory env var or dependency. Extension 0.8.3.

Out of scope: the app and the server (`share.ts` already knows the host), the add-in, reading the message body, Gmail changes, a sidebar.

Roadmap: none; the recogniser follows the client it reads, from a user report of 30 December.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `share-capture`: "Mail message recognition" adds the `outlook.cloud.microsoft` host and the reading-pane subject; "Clip to note from the extension" recognises a mail as Add to OpenTodo does.

## Impact

- Extension: `mail.js` (hosts, selector table, subject in `readMailHeader`, the shared `mailOf`), `popup.js` and `background.js` (both call `mailOf`; the background's direct capture fills the mail in), `popup-state.js` (`prefill` does not repeat the subject), a fixture and the tests, the extension changelog and README.
- Docs: `docs/capture.md` (the browser extension's mail paragraph and Clip to note).
- Server, web, data model, sync, privacy: none. The extension still calls no API in Review in OpenTodo mode and holds no permission for any mail host.
