## Decisions

- **D1 One grammar.** An attachment's app link is what `origin.IsAppLink` / `isAppLink` accept: the shared vectors, deny list and hidden-character rule already cover it. The server accepts it without the viewer's list, which is personal; clickability is decided on the viewer's device (`app-links` D3).
- **D2 Opening.** `openAttachment` hands an app link to `openAppLink`, never `window.open`; when the viewer's list doesn't allow it, it throws an `AttachmentError` whose message names Settings → Integrations → Links to other apps, shown where the attachment list shows open errors.
- **D3 Name.** No name given: the scheme with a capital ("Obsidian"), on the device and in the REST route alike.

## Data model

None: `attachment.url` keeps its type; only its accepted values widen. Convergence and offline behaviour unchanged.

## Interface budget

No new control, row, property or shortcut. The list's meta reads `Link · obsidian:` instead of a host.
