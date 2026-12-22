# Unlinked mentions off by default

## Why

Unlinked mentions scans every task, project and note for plain-text occurrences of the item's title and shows a folded line under Linked references. With short or common project names that line is noisy (GitHub issue #2246), and the scan only needs to run when someone wants it. The switch added for #2246 is on by default, so people must find it and turn it off on every device; now that the switch exists, the safer default is off until the user opts in.

## What Changes

- **Unlinked mentions is off by default.** Settings › Features keeps the **Unlinked mentions** switch, stored as the synced personal preference `user_prefs.unlinked_mentions`. Only `"on"` shows the section; an empty, `"off"` or unknown value reads as off and is kept. While it is off, nothing is scanned and the folded Unlinked mentions line does not show under any note, task or project. Turning it on scans and shows the line on every device of the account; turning it off stops the scan and hides the line. Linked references show as before either way, and nothing is written to any note.

Not **BREAKING**: no op field is added, renamed or removed; the existing preference's empty default now reads as off.

Out of scope: a per-project switch, a minimum title length setting, and scanning only on demand. An explicit stored `"on"` keeps showing the line.

ROADMAP: not on the roadmap; GitHub issue #2246.

## Capabilities

### Modified Capabilities

- `note-links`: MODIFIED "Unlinked mentions can be turned off" (now off by default, turned on in Settings → Features).
