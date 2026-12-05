# A switch for Unlinked mentions

## Why

With short, common project names the folded Unlinked mentions line appears under many items, which some people find noisy (GitHub issue #2246). Linked references are wanted either way.

## What Changes

- **Settings › Account › Profile › How you work** gains **Unlinked mentions**, on by default, a synced personal preference (`user_prefs.unlinked_mentions`, "off" hides; empty or anything else shows). Off hides the folded line under Linked references of notes, tasks and projects; Linked references stay, and nothing is written to any note.

Not **BREAKING**: one additive preference.

Out of scope: a per-project switch, and a minimum title length setting.

ROADMAP: not on the roadmap; GitHub issue #2246.

## Capabilities

### Modified Capabilities

- `note-links`: ADDED "Unlinked mentions can be turned off".
