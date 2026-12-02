# Proposal

## Why

Two pieces of the sidebar move or take room they should not (GitHub issue 2398):

- **The Tasks / Notes switch moves.** It lives in the sidebar's scroller. Where scrollbars take room (Windows, Linux, macOS with "always show scrollbars"), the Tasks space overflows and the scrollbar takes about 10 px of the column; the Notes space fits, the scrollbar goes, and every row, the switch included, grows by those 10 px. Its two halves are also as wide as their own labels ("Aufgaben" / "Notizen"), so they differ.
- **The sidebar toggle takes a header slot on every page.** From 1024 px each page header starts with a 28 px button (on Today and Upcoming a whole row holds little more), and the collapsed rail repeats it as an Expand button in its footer. The toggle belongs to the sidebar, not to the page.

## What Changes

- The sidebar's scroller reserves its scrollbar's room, so the column has one width whatever a space holds; the icon rail draws no scrollbar (its edge fades show what is hidden), so its icons stay centred.
- The space switch is two equal halves of the row's width, in every language; a label too long for its half is cut, never pushing the other.
- The sidebar toggle becomes one small round button (24 px) centred on the boundary between the sidebar and the page, level with the sidebar's header row. With a mouse it shows while the pointer is over the sidebar or it, or the drag edge, has keyboard focus; on touch and while the sidebar is the icon rail it always shows. It keeps its names ("Hide sidebar" / "Show sidebar"), `[` in its tooltip, its place in the Tab order (after the sidebar) and mirrors right to left.
- Page headers no longer show the toggle; the rail's footer no longer has Expand.

Out of scope: the page header's layout otherwise (its top row on day pages, owned by the page-layout work), the drag edge's behaviour, the phone drawer, and the widths below 1024 px (the sidebar does not collapse there). No ROADMAP row: interface polish of shipped work.

No data, op schema, route or environment variable change. Not **BREAKING**.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: "Resizable sidebar" and "Compact sidebar on a desktop" name the edge toggle; "Sidebar toggle in the header" is replaced by "Sidebar toggle on the sidebar's edge"; new "The sidebar keeps its width between spaces".

## Impact

- `web/src/app/SidebarEdgeToggle.tsx` (new), `Shell.tsx`, `Sidebar.tsx`, `SidebarFooter.tsx`, `SpaceSwitch.tsx`, `useRoomFold.ts`; `web/src/ui/patterns/PageHeader.tsx` loses the toggle and `ui/patterns/sidebarToggle.ts` goes; `web/src/index.css`.
- Docs: `docs/sidebar-counts-and-order.md` ("Fold the sidebar to icons"), `docs/interface-guide.md`.
- Catalogs: "Expand sidebar" and "Collapse sidebar" removed from every language; "Hide sidebar" and "Show sidebar" kept.
- Phone: nothing under `web/src/phone`. The phone drawer renders the same Sidebar: the switch's halves are equal there too, and the scroller's reserved gutter is zero with overlay scrollbars (every phone).
- Baselines: the sidebar and shell stories at 1280 px.
