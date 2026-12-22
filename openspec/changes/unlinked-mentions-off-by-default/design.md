# Design

## D1. Existing synced preference, default off

The **Unlinked mentions** switch already exists in Settings → Features as `user_prefs.unlinked_mentions` (GitHub issue #2246). Changing its default needs no op-schema change: `unlinkedMentionsOn` reads only an explicit `"on"` as on, while an absent row, `""`, `"off"` or any unknown value reads as off without rewriting the row. `setUnlinkedMentions` keeps writing `"on"` and `"off"`, so an account's choice works offline first and converges by last-writer-wins across its devices. The existing Settings row's checked state follows this read, so it starts off for an account that never chose.

## D2. No scan while off

`LinkedReferences` mounts `UnlinkedMentions` only when the preference is on. While it is off, `useMentions` never mounts, `findMentions` never runs and no mention cache or performance mark is touched; explicit links still render in `ReferencesSection`. Turning the switch on re-renders the live `useUserPrefsRow()` value and mounts the section with its count; turning it off unmounts it and hides the line.

## D3. Settings row and docs

The row stays in Settings → Features → Notes and habits with its existing label, description, icon and guide link, so no new interface strings or catalog entries are needed. The Settings search index already lists `unlinked-mentions`. `docs/note-links.md` and `docs/settings-features.md` state that the feature is off by default and where to turn it on.

No new screen or pattern: the existing row, switch and guide link are unchanged.

## Data model

No op, entity or field changes: `user_prefs.unlinked_mentions` is already a string field defaulting to `""`; only how the client interprets its value changes. No dependency; image size and memory unchanged.

## Interface budget

No chrome row, task property, sidebar destination, scroll region or shortcut is added.
