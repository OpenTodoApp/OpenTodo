# Proposal

## Why

A person asked whether **Show full task titles** works in the mobile app: toggling it made no difference. It does in the web app, but since native screens became the default (1.24.0) the iPhone and Android apps draw Today and the lists themselves, and their rows always cut the title after two lines: the list view never told them about the preference.

## What Changes

- A native row (`ShellRowView`) carries the optional `fullTitle: true` while the account has Show full task titles on. The web app sets it on every row of Today and the lists it hands a shell.
- The iPhone and Android rows drop their two-line limit on the title when it is set.
- Additive to the bridge contract (version 3, not yet released): an older app ignores the field and keeps two lines, as before.

Not **BREAKING**: no op field, route, mandatory env var or dependency.

Out of scope: Today's cards (briefing, close the day), which are not task titles.

Roadmap: none; ROADMAP.md is unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `appearance-preferences`: Show full task titles reaches the native lists.

## Impact

`mobile/contract/schema/channel.json` and its generated files, `web/src/app/surfaces/listParts.ts`, `useListView.ts`, `useTodayView.ts`, the iOS and Android `TaskRow`, their row mapping and tests, the `list-detailed` fixture.
