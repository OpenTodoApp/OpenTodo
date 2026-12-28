# Proposal

## Why

People support OpenTodo through GitHub Sponsors and Buy Me a Coffee, and the app never says thank you. The maintainer asked on 2026-12-28 for an optional "supporting member": it adds no function, only a badge, a letter and small decorations. Whoever has paid once, one-off or monthly, is a member for good.

The maintainer chose the stamp of the year among three badges, then all four decorations shown around it, and asked for a letter in their own words.

This change advances no ROADMAP.md item.

## What Changes

- **A stamp.** A member has a stamp with the year of their support beside their name in the sidebar.
- **The arrival.** The badge arrives as an envelope that is postmarked and holds a letter from the maintainer. It can be read again in Settings.
- **Special stamps.** "First day" for those who supported before the badge existed, and one for people who help with code, words or time without paying.
- **An album.** Each year brings a new drawing. Every member has all of them from their first year on, without paying again, and picks the one beside their name.
- **A postcard**, saved as a picture.
- **A postmark on a finished day**, in place of Today's drawing.
- **A signed key.** The badge is a key made for one account. The server checks it by itself, whichever way it arrives. It never expires, and no server contacts anyone about it.
- **Getting it.** "Get my badge" opens a small page of its own, supporter.open-todo.app, which checks the support and leads back with the key. Pasting the key works too.
- **The supporter service**, `cmd/opentodo-supporter`, run by the project. It is built and tested here; it goes online only on the maintainer's yes.
- **In the native apps** the coffee and GitHub Sponsors links of About are hidden, with the rest of the invitation.

## Out of Scope

- Any function, theme or app icon for members only.
- Showing the stamp to other people, and a badge for a whole server.
- Reminders to pay, counters, and prices inside the app.
- The same in OpenTodo Family and OpenTodo Read.
- No new environment variable, no outbound request, no dependency. The op log gains two additive fields; nothing is **BREAKING**.

## Capabilities

### New Capabilities

- `supporting-member`: the key, the stamp, the arrival and its letter, the album, the postcard and the postmark.

### Modified Capabilities

- `settings-navigation`: About section.

## Impact

- Server: `internal/sync/ops.go` (`user_prefs.supporter`, `user_prefs.supporter_look`), a new `internal/supporter` (the account code, parsing and checking a key), `internal/sync/apply.go` (refusing a key that does not verify), a new `internal/httpapi/supporter.go`, `internal/httpapi/demo.go`.
- Service: `cmd/opentodo-supporter`, `internal/supporterd`; `internal/clientip`, shared with the push relay.
- Web: `web/src/app/supporter/` (loaded when needed), `SidebarFooter.tsx`, `AboutSection.tsx`, Today's empty view.
- Docs: a page for people, `docs/supporter-service.md`, `docs/api.md`, `docs/sync.md`, `docs/design-decisions.md`.
- First load: the 18 px stamp only; measured with `make bundle-budget`.
