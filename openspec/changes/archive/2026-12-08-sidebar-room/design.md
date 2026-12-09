# Design

## Context

`SidebarHeader` (`web/src/ui/patterns/Sidebar.tsx`) is one row: a `left` slot (`min-w-0 flex-1`) and the Search `IconButton`. It has no slot for a second action. In the rail it hides Search, and `SidebarFooter` draws a Search `SidebarItem` instead. `AddTaskItem` (`web/src/app/sidebarDestinations.tsx`) is a `SidebarItem` in the scroller, under the space switch, with an 18 px accent circle and the `q` hint. The shared mark is a 14 px `users` icon in `SidebarItem`'s `badge` (`SidebarProjects.tsx`). The two reveal patterns in `index.css`, `.ui-reveal` and `.hover-reveal`, hide by opacity only and keep their width, on purpose, so that nothing moves on hover.

## Goals / Non-Goals

**Goals:** one row less above the destinations; Search in one place whether or not the sidebar is collapsed; a shared project's name gets the mark's room with a mouse.

**Non-goals:** a general "actions" slot in the header for other buttons; changing the reveal of counts and menus.

## Decisions

**D1. Add task is a header action, not a slot, at the row's end.** `SidebarHeader` gets `onAdd`, `addLabel` and `addShortcut`, drawn as a ghost `IconButton` with the `plus` icon after Search, the same size and tone as Search (28 px with a fine pointer, 44 px on touch by `IconButton`). A generic `actions` array was considered and rejected: the header is meant to stay at two buttons, and a typed prop keeps it that way.

A first version put the phone's add mark (a plus on a filled accent disc) between the workspace control and Search. The independent review on the shots found two faults, and the owner agreed on 2026-12-07:
- Next to "Personal ▾" a + reads as "add a workspace": its meaning came from its neighbour.
- The filled disc was the loudest thing in the sidebar, louder than the current row, and a second + style beside the groups' plain New.

At the row's end the + is a global action apart from the workspace, as the compose button is in Apple Notes and Linear.

**D2. The `q` hint moves into the tooltip only.** A printed `q` at the end of a row has no place in a 28 px button. With "Show shortcut hints" on, the tooltip already names the key in every case, which the spec kept. The hint preference stays for the destinations' `g` keys.

**D3. The rail's top is workspace, Search, Add.** In the rail `SidebarHeader` renders three stacked marks in the row's order instead of hiding Search; `SidebarFooter` drops its rail-only Search item. The footer then holds the account, the assistant, the bell and the relay indicator, one item fewer. This fixes the move of Search between the two states, which goes against the rule that a control keeps its place (consistency, the `nav-hierarchy` rule of the UI/UX rules).

**D4. A project row's end lays over the name with a mouse.** With a fine pointer and hover (`@media (hover: hover) and (pointer: fine)`), a project row is `ui-room-row`:
- Its menu button (`ui-room-menu`) is positioned at the row's end and takes no width, as `ui-swap-menu` is. It lies over the row's own button, so it is at least 24 × 24 px (WCAG 2.5.8 target size).
- `SidebarItem` gets a `reveal` prop for the marks that show only on hover (the shared mark). With `trail="room"` it puts them and the hover count in one trail (`ui-room-trail`) positioned at the end of the row, before the menu's place.
- The trail is transparent at rest, so the name runs to the row's end. On `:hover`, `:focus-within`, with the menu open, and on the current project (`aria-current`), it shows on the row's background (`--color-hover`, `--color-selected` on the current row), with a 1.5 rem fade at its start. It stays 2 px inside the row's edges, so it never covers the focus ring. The name's text never reflows. While the pointer is on the menu, and while the row has focus, the row has its hover background, the trail's own.
- The unread dot stays inline: it is state and shows at rest.
- Touch, the rail and every count on (`ui-swap-row`) are unchanged.

A first version hid only the shared mark (`display: none` at rest). The review found the name gained almost nothing, because the hover count's and the menu's slots still kept about 50 px. It also found the name grew shorter on hover, from "Home renovatio…" to "Home renov…", as the mark took width from it. An overlay fixes both.

The alternatives:
- Keep the slots and shorten the gaps: a few pixels gained, and the name stays cut.
- Show the trail only when the name fits: needs a measurement for every row on every resize.

The overlay covers the end of a long name while the row is hovered; the full name is the row's tooltip, as before. Label, view and favourite rows keep their reveal for now. Giving them the same row is a follow-up, recorded in the ROADMAP row.

**D5. Data model, budget, size.** No op field, no route, no server change, nothing new is written. No dependency: image size and memory unchanged. Interface budget: the sidebar's primary destinations stay at most 6; the header row stays one row of 40 px or less; the sidebar keeps its one scroller; no new shortcut (Add task keeps `q`, Search keeps `Mod+K`). The content column's chrome above a list's first item is not touched.

## Risks / Trade-offs

- **People who learnt the Add task row look for it under the switch.** → The button is in the same top-left area and keeps `q`; the release note says where it went.
- **Three buttons in the header leave the workspace name less room.** → About 32 px less. A long name already ends with an ellipsis and the full name is the tooltip; the scenario "A long workspace name" checks it.
- **On hover the trail covers the end of a long name.** → The name does not move and the full name is the row's tooltip; the fade marks where the name continues.
- **Project rows and the other rows differ with a mouse.** → Until the follow-up gives labels, views and favourites the same row, a project's name runs further at rest than a view's.

## Migration Plan

One pull request. No data migration. Reverting is reverting the commits.
