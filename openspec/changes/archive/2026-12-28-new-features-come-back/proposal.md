# Proposal

## Why

People (1.32.0) arrived off, and the owner of a server did not learn it existed: the sidebar's "n more features" button counts only the workspace's eight switches, so a feature that is the person's own (People, Goals, Billing…) never shows there, and nothing brings the button back when a release adds a feature. Someone who chose Hide this button never hears of a new feature at all.

## What Changes

- **The button counts the person's own switches that start off** too: People, Goals, Objectives (where the workspace allows Reviews), Time sectors, Energy levels and Billing. A member who cannot change the workspace's switches sees the button for their own.
- **New first**: a feature a release adds (a list in the code, starting with People) shows first in the sheet under **New**, its tile saying New instead of Off, until the sheet has been opened once.
- **Back once after Hide**: after Hide this button the button comes back, counting only the new features the account has not been offered, and leaves again once the sheet has been opened. The switches it showed before never come back with it.
- **The sheet** groups the tiles: New, For everyone in this workspace (owner and admins), Just for you; each with its line, What each one does and Hide this button as before.

Offering is recorded as `seen:<feature>` in the synced `user_prefs.tips`, beside `features`. No new field, route, dependency or environment variable. Not **BREAKING**.

## Out of scope

- Desk (the server owner's switch) and the switches that start on (Unlinked mentions, Formatting button).
- A "what's new" page or release notes in the app.

ROADMAP: none; an enhancement of the shipped first-run discovery.

## Capabilities

### Modified Capabilities

- `first-run`: More features in the sidebar.
