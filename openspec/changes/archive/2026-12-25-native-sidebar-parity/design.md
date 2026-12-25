## Decisions

- D1: Android icons. `scripts/native-icons.mjs` writes the Lucide path data of the icons a `sidebar` view can name into `SidebarIcons.kt`, turning circles, rectangles and lines into paths, since Compose parses path data only. The drawing uses the web's 1.75 stroke. Inbox, Today and Upcoming use the rail's drawables, as on iOS. A name the table lacks shows no icon, so a newer web app never breaks an older shell; a test fails when the web names an icon the table lacks.
- D2: pages under the rail. On a tablet with the rail on a side, the page layers fill the window's width and the frame sends the rail's room as `insetStart` and `insetEnd` (by the page's own start and end, so right to left is right). The web app gives `main` that margin, as it gives its own rail 5.25rem; the frame's rail is 84 pt, the same. A task's floating panel keeps its own width and gets no inset. The web app caps the inset at 400 px.
- D3: workspaces. The view's first group is the switcher, only with two or more workspaces and not while an encrypted account is locked. Its title names the current workspace ("Workspace: Family"), so no entry needs a check mark; its entries are All workspaces (unless already there) and the other workspaces, each with its colour, or a plain circle without one. An entry's route is `/workspaces/<id>`, which the web app's `navigate` intent turns into `switchWorkspace`, the switcher's own call, so the page moves on as it does on the web. The group does not fold.

## Risks

- D1 and D2 cannot be built here; the Android and iOS builds run in CI.
