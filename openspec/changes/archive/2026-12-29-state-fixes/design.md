# Design

## Context

Ten findings from a screen review, each a break of a rule the interface guide or the design system already states. Each was reproduced in `make preview` before the fix (the calendar with a Playwright check that samples the page every 100 ms after navigation).

## Decisions

### D1. The calendar keeps its frame while it waits

`CalendarView` and `MonthView` provide `CalendarLoading` (`app/calendar/calendarLoading.ts`), true while `useLiveTasks()` is `undefined`. The grid draws its frame at once (the weekday header, the cells, the hour lines); the day's load figure, the Unscheduled lane's word and "Nothing planned." stay invisible, keeping their room, and slots wait for the tasks (`useSlotViews(…, loaded)`), so nothing reads as an empty day and nothing moves when the tasks arrive. A first version swapped the grid for list-row skeleton bars; review found that the wrong shape and a jump on load.

### D2. One focus ring

A zero-specificity rule in the base layer draws `outline: 2px solid var(--color-focus)` with a 2 px offset on `:focus-visible`, and none on an element a tap focused (`data-tap`). Anything with its own ring (utilities, components) still wins; what had none (a row's open button, which showed the browser's black outline) now shows the token ring. The composer frame drops its `focus-within` outline (the `outline-focus` variant was not generated, so it drew `currentColor`) for the field's focus: border in the focus colour and the soft ring, only while its text field has focus, not its tool buttons. A tab panel and a scroll region draw the ring inside their edge (`outline-offset: -2px`), the tab panel widened by 8 px each side so the ring does not touch its text; nothing a tap focused shows a ring.

### D3. No destructive control on open

`entryOf` in `ui/overlay/stack.ts`, which picks where focus goes when an overlay opens, skips `.ui-btn--danger` as it skips Close. The phone date sheet's Clear becomes `variant="danger"` (the same red text). A sheet whose only control is destructive rests on the panel. An overlay a tap opened rests on itself (`lastInputWasTap()` in `lib/inputMode.ts`); one a key opened starts on its first choice. `ConfirmDialog` already puts focus on Cancel.

### D4. Bulk toast: count what changed

The single-task actions and the bulk actions already go through `applyBatch` and the batch log, so a bulk change already has Undo. The finding's toast had none because the action changed nothing (the ticked tasks already had no priority): `applyBatch` returned no batch, but the label counted the ticked tasks. Priority now counts its changes, like labels and dates; an empty change says "Nothing to change" (an existing message) without Undo. No op type, no new undo path.

### D5. Disabled primary

`.ui-btn--primary:disabled` takes `bg-selected text-muted` with no shadow, on top of the base half opacity. In the light theme it is a grey chip as before in spirit; in the dark theme it no longer shows the deep accent that read as enabled. Secondary, ghost and danger already read as disabled at half opacity in both themes.

### D6. One Inbox number, one dot

The spec defines the header's count as Inbox tasks per `project-organization`, which includes subtasks: the sidebar's 5 was right, the header's 3 (top-level rows) was not. `useInboxCount()` in `app/tabCounts.ts` counts open Inbox tasks with the same predicate as `sidebarCounts` (`isInboxTask` with the parent walk), live rather than settled, so the header shows it with the list. The header and the daily check use it; the phone's Process button drops its own number (the head says "5 to sort" right above it). The triage queue stays the top-level tasks (its spec), so its progress counts its queue.

The tab bar's filled count and the bell's filled count become one accent dot (6 px on a tab, 8 px on the bell, as before for one notification); the number stays in the accessible name ("Inbox, 5 tasks", "Notifications, 3 unread").

### D7. Ellipsis in row cells

Row cells use `overflow: clip` so a cut value keeps its baseline. Unlike `hidden`, `clip` does not give a flex item an automatic minimum width of zero, so the `.truncate` span kept its full width and the cell cut it with no ellipsis (labels and dates had a one-off `min-width: 0`). One rule gives every `.truncate` in a cell `min-width: 0`. `TruncatedText` already supplies the tooltip and focus while cut.

### D8. Hour grid

With a fine pointer the grid's column is 16 px (the largest dot is 16 px), so 2.5 rem plus 24 columns is 424 px and fits the half-width card at 1280 px. Touch keeps 24 px and scrolls inside the card with its fades, as the statistics spec allows.

### D9. Theme cards wrap

`ThemeList` and the accent tiles are a grid of two columns below 640 px (three and four from 640 px, as before), with no inner scroller.

### D10. Role labels

`roleLabel()` in `lib/roleNames.ts` maps a role to its capitalised catalog label ("Owner", "Admin", "Editor", "Viewer", "Member"); selects, chips and badges use it, sentences keep `roleName()`. "Editor" and "Viewer" are new in every catalog.

### D11. Toasts stack

Each toast host keeps its own `ToastRegion`. Regions register with one stack in `ui/overlay/Toasts.tsx`: per side, the region that started showing last sits at the edge and each earlier one is offset by the heights above it plus 8 px (`--toast-stack`, kept current by a ResizeObserver). The DOM and each host's clearance logic stay as they were.

### D12. Smaller fixes from review

The habit card clamps its name with an inner span (a button does not clamp its own lines). The row shown in the panel drops its hover actions (`useIsPanelTask`, which re-renders only the row that gains or loses the panel), so its title ends in an ellipsis instead of under the toolbar. The Share field's placeholder is "Email", and its basis is 8 rem, so Share stays on the field's row at 390 px.

## Interface budget

No row, scroll region, property, destination or shortcut is added. One scroll region is removed on the phone theme page (the cards no longer scroll sideways), and the Statistics hour grid no longer scrolls at 1280 px. The phone's Inbox bar loses a number, not a control.

## Data model

None. No op schema change, no new field.

## Risks

- The base focus rule shows the token ring on any element that relied on the browser's outline; that is the intended change. Elements that set `outline-none` without a ring of their own were already refused by the token lint.
- Dependency and size: none.
