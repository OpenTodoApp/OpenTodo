# Proposal

## Why

With Native screens on, opening the phone's menu from a native list (Inbox, Today, Upcoming) switches the screen behind the drawer to the web version of that list (GitHub issue 3642, Android and iPhone). The page reports the open drawer as something covering its list, so the native list steps aside, the same way it does for a sheet or a dialog. The screen jumps, and the drawer opens over a different-looking page.

## What Changes

- When the phone drawer is the only thing over the list, the page reports it with `covered` `drawer: true`. It does this only for a shell that lists the new `frame-drawer` capability. The page then draws only the drawer and its scrim, over a clear background.
- The iPhone and Android frames keep the native list shown in that case. They put the page, with its drawer, over the list and keep the bar on top. Screen readers read the drawer, not the list behind it.
- Anything else over the drawer (a dialog opened from it) covers the page as before. Shells without the capability, and web apps without the field, behave as before.

Out of scope: the drawer's content (unchanged), the tablet's native sidebar. No op field, route, setting, environment variable or dependency.

Roadmap: none (a fix to the native screens).

## Capabilities

### Modified Capabilities

- `native-surfaces`

## Impact

Contract `mobile/contract/schema/channel.json` (`ShellCovered.drawer`) and `shell.json` (`frame-drawer`), under `x-since` 6, and the generated files. Web: `app/ShellChannelHost.tsx`, `app/Shell.tsx`, `lib/surfaceRequests.ts`, `index.css`. iOS: `Frame/FrameController.swift`, `Bridge.swift`. Android: `frame/Frame.kt`, `Bridge.kt`.
