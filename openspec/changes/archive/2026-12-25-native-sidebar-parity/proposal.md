## Why

Three gaps left after the iPad fixes of 1.29.0 (#3622). The Android tablet's native sidebar draws no icon beside its entries, while the web's and the iPad's do. On an iPad the web pages (Board, Settings) start beside the rail, so the page's background stops at a strip under the rail that the native list no longer has. With native screens on, a tablet has no way to change workspace (#3537): the native sidebar has no switcher.

## What Changes

- Android: the native sidebar draws each entry's icon as the web names it, the rail's own drawing for Inbox, Today and Upcoming and the Lucide drawing for the rest, generated from the web's icon set.
- iPad: a web page is drawn under the rail to the window's edge, as the list is; the `frame` event tells the page the rail's room (`insetStart`, `insetEnd`), and the page keeps its content beside it as beside its own rail.
- The `sidebar` view gains a workspaces group with two or more workspaces: titled with the current workspace, it lists All workspaces and the other workspaces; choosing one switches as the web switcher does, through the `navigate` intent with a `/workspaces/<id>` route.

## Impact

- Contract: `ShellFrame.insetStart` and `insetEnd` (additive).
- Web: `surfaces/sidebarView.ts`, `surfaces/useSidebarView.ts`, `workspaceNav.ts`, `ShellChannelHost.tsx`, `nativeFrame.ts`, `Shell.tsx`.
- Android: `kit/SidebarIcon.kt`, generated `kit/SidebarIcons.kt` (`scripts/native-icons.mjs`, checked by `make repo-check`), `surfaces/sidebar/SidebarScreen.kt`.
- iOS: `Frame/FrameController.swift`, `Surfaces/List/SidebarScreen.swift` (two more symbols).
- No op, route of the web app, setting or dependency.
