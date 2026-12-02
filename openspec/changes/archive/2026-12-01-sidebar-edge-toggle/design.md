# Design

## Context

The sidebar column (`Shell.tsx`, `aside[data-sidebar]`) holds the Sidebar and, from 1024 px, the 4 px drag edge (`SidebarResizer`). The space switch (`SpaceSwitch`, notes-space D1) is a `SegmentedControl` with `fill` at the top of the sidebar's one scroller (`data-sidebar-scroll`). The toggle was registered by the shell in `ui/patterns/sidebarToggle.ts` and drawn by `PageHeader` as its first control (precision-shell D2); the rail's footer had its own Expand button.

## Decisions

### D1. One column width whatever the space holds

The sidebar's scroller gets `scrollbar-gutter: stable`: a space that overflows and one that fits lay out at the same width, so nothing in the column moves when the space changes (or when a project group opens far enough to overflow). The icon rail draws no scrollbar instead (`scrollbar-width: none`), since a 56 px column cannot spare a gutter and its icons must stay centred; it still scrolls by wheel, touch and focus, and the fades of `.ui-scroller` show what is hidden. With overlay scrollbars (macOS default, every phone) the gutter is zero, so nothing changes there.

The switch drops `fill` and takes the row's width with the control's equal columns (`minmax(0, 1fr)`), so the halves are equal in every language and a long label is cut in its own half.

Rejected: moving the switch out of the scroller into the pinned header. It fixes the switch but not the rows under it, which jump the same 10 px, and it takes pinned height from short screens (sidebar-small-screens). Rejected: measuring the scrollbar and padding by it in script; CSS has the property.

### D2. The toggle on the sidebar's edge

`SidebarEdgeToggle` is a 24 px round button (surface fill, default border, the first shadow step, a 12 px chevron in the muted tone) placed in the column, centred on its end edge, so half of it sits over the page's frame: on the boundary it controls. Vertically its centre is level with the sidebar's header row (the workspace control), the first row of both columns, clear of the search button (12 px with a scrollbar gutter, 4 px without) and inside the page's own padding. Beside the 56 px rail it sits 6 px further toward the page (its centre 6 px past the boundary), so it keeps 10 px from the workspace picture instead of 4 (pull request 2414 review). The chevron points the way the sidebar goes (left to hide, right to show) and mirrors right to left with the other line icons.

It is one control for every page, so it never moves between pages, and page headers start with their title again. The rail's footer Expand button goes: the edge toggle always shows on the rail.

Rejected: keeping the toggle in the header but smaller (still a header slot on every page, and away from what it controls); a full-height clickable edge (collides with the drag edge, whose click already switches widths); the handle at mid-height (far from the pointer's usual path and from the header row people looked for it in).

### D3. Shown when it is wanted, always reachable

With a fine pointer and hover, the expanded sidebar's toggle is transparent until the pointer is over the sidebar (the column includes the toggle, so reaching it keeps it shown), it has keyboard focus, or the drag edge has keyboard focus; opacity, never `display`, so it stays in the Tab order and the accessibility tree. On the rail it always shows, so expanding is always one visible click. On a coarse pointer it always shows. Every touch button gets a 44 px minimum size (index.css); the toggle is exempt, so its circle stays 24 px and on the boundary, and its target is a pseudo-element 44 px tall and as wide as the room allows (36 px beside the sidebar, 33 px beside the rail), clear of Search or the rail's workspace picture and ending 4 px before the page header's first control behind the page's 24 px gutter; WCAG 2.5.8 asks for 24 (the first version grew to a 44 px circle with a 62 px target over both; pull request 2414 review). `scripts/ui-check/edge-toggle.spec.ts` measures both with a touch pointer. It is a button named for its action ("Hide sidebar" / "Show sidebar"), with `aria-expanded` and `aria-controls` pointing at the sidebar, `[` in its tooltip, and the focus ring of the kit. While the sidebar is folded for a docked panel (tablet-layouts D2) it opens the sidebar exactly as `[` does.

Stacking: the column is `position: relative` with the sticky layer from 768 px, above the page's sticky header (raised) and below the side panel, menus and dialogs, so the half over the page is never covered by the page and never covers a menu.

Rejected for the rail: moving the toggle below the header row, where it would overlap the space switch's icons, which reach the rail's edge.

Rejected: always visible with a mouse (a permanent mark on every screen's edge); shown only when the pointer is near the edge (a hidden target for people who do not know it is there; hovering the sidebar is the larger, discoverable zone).

## Data model

None. The collapse state stays per device in `ot.sidebar.collapsed`.

## Size

A component of a few lines and a few CSS rules; the store module goes. No dependency; no effect on image size or memory.

## Interface budget

Removes one control from every page header's row; adds no row of chrome. Primary destinations, task properties and scroll regions are unchanged. The shortcut `[` is unchanged and still registered once (`global.sidebar`).
