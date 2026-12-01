## Context

GitHub issue 2193: the sidebar pinned the workspace row, the Tasks and Notes switch, Add task and every primary destination above its scroller. Promoted destinations (appearance-preferences) add pinned rows, so on a short screen the pinned part took the whole column and the scroller had no height.

## Decisions

**D1. Two pinned ends, one scroller between them.** The workspace row (with search) stays at the top; the day's schedule and the footer stay at the bottom. The space switch, Add task, the primary destinations and the More row or group move into the existing `[data-sidebar-scroll]`, above Favourites. Rejected: a second scroller for the destinations (two scrollers in one column, against "Three columns, three scrollers"), and pinning the destinations only while they fit (a measurement per resize, and a sidebar whose layout changes with the window's height).

**D2. Nothing moves at rest.** The header row's bottom margin shrinks by 4 px and the block that holds the destinations gets 4 px of top padding instead. The block keeps a focus ring's room at the scroller's top edge, and the sticky group headers still stick at the scroller's top, with no strip above them where rows show through.

## Interface budget (docs/interface-guide.md)

- Scroll regions: unchanged. The sidebar still has exactly one vertical scroller; the content column and the panel are untouched, so a screen stays at three.
- Primary sidebar destinations: unchanged. The same destinations in the same order and the same More group; only where they scroll changes. Promotion keeps its rules.
- Chrome above a list, task properties, shortcuts: untouched. No new label, control or setting.

## Data, dependencies, size

No data model change, no op, no dependency. No effect on the image size or runtime memory.
