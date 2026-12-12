# Design: native-tablet-android

## Context

- The phone frame (`native-chrome-android`) draws the tab bar, the add button and the stack, and steps aside at 600 dp: `NavStack.framed(setting, widthDp, onServerPage)` is false from 600 dp, and `MainActivity.onConfigurationChanged` calls `frame.update()` so a fold or a rotation switches between the frame and the plain web view.
- The native lists (`native-lists-android`, `native-lists-polish`) draw Today, Inbox, Upcoming, a List project and a label through one `ListSurface` and `ListScreen`, fed by the `today` and `list` views, and keep the last five lists' surfaces.
- The web tablet layout (`tablet-layouts`, archived 2026-11-22) chooses panes from the width: phone below 600 px, task as an overlay from 600, the sidebar from 768, list and task side by side from 900, the sidebar folding to its rail while the list would keep less than 25rem.
- `tablet-shells` makes the Android activity resizeable and keeps state across resize and fold. This change needs that, and is applied after its Android half.

## Goals / Non-Goals

**Goals:** the phone's native set on Android tablets, open foldables and wide split windows; the sidebar, list and detail layout drawn natively; no lost state when the width changes; a hardware keyboard that works as in the browser.

**Non-Goals:** a native task page, native sidebar editing, iPad, more than one window.

## Decisions

### D1. One frame, two layouts, chosen by width

`Frame` keeps one stack and one set of surfaces, and lays them out by the window's width in dp:

| Width | Layout |
| --- | --- |
| < 600 | The phone frame, unchanged. |
| 600 to 899 | Sidebar (fixed 280 dp, or its 72 dp rail when the list would keep less than 400 dp) and the content area. A deeper page (a task, Settings) is pushed in the content area; the sidebar stays. |
| ≥ 900 | Sidebar, list and detail. The detail pane takes the width the list leaves above 400 dp, at least 360 dp. A task opened from a list shows in the detail pane; other deeper pages are pushed over list and detail together. |

`NavStack.framed` becomes `layout(setting, widthDp, onServerPage)`, returning `None`, `Phone` or `Tablet(detail: Boolean)`. The same numbers as `tablet-layouts` (600, 900, the 25rem list floor) keep the native and web layouts identical at each width, so turning the switch off never moves a pane.

There is no tab bar and no drawer on a tablet: the sidebar holds the destinations. The add button stays at the bottom right of the list.

### D2. The `sidebar` view

The contract gains the view `sidebar` with no arguments. Its data, `ShellSidebarView`, comes from the web sidebar's own model so the two can't drift:

- `destinations`: the primary destinations in the person's order (`sidebarDestinations`, `useSidebarCounts`), each `{ route, title, icon, count, a11y }`.
- `groups`: favourites, projects (with folders as nested groups and each project's colour and progress), labels and filters, as `useSidebarGroups` gives them, each group foldable with its fold kept where the web sidebar keeps it (the `fold` action of the `task` intent, as `native-lists-android` D3).
- `selected`: the route the sidebar marks.
- `menu`: All projects, All labels and Settings, the web pages where projects and labels are made and arranged.

The view comes from `useDestinations` (whose rows now carry their route, label, icon and count beside their node), `useSidebarGroups`, `useSidebarCounts`, `useFavourites`, `useLabelData` and `useViews`: the hooks the web `Sidebar` reads. It covers the Tasks space; the Notes, Habits and Goals spaces stay web pages. A fold arrives as the `task` intent's `fold` with `route: "sidebar"` and the group's id (`more`, `projects`, `labels`, `filters`) or `project:<id>` as the section.

Like every view, it carries titles only while an encrypted account is unlocked. When the account is locked it carries the destinations and their counts, with no project or label names (umbrella D6).

### D3. The task in the detail pane

The detail pane is the web view, sized to the pane. When the person opens a task from a native list at ≥ 900 dp, the frame navigates the web view to the task's route and shows it in the pane. The web app renders the task page at that width as it does on a phone, because the web view is the pane's width, and the frame's `hosted` keeps its tab bar out. The `frame` event gains `sidebar: true` while the native sidebar shows, and the page then leaves out its own sidebar, drawer and rail, so a web page shown beside the native sidebar (a board, the calendar) never draws a second one. The native list keeps its scroll and marks the open row itself: the shell knows which task the pane shows. Closing the task (Esc, the page's close, Back) brings the page back to a list route at depth 0, and the frame then shows the pane's empty state, the app's mark with no text, instead of that page.

Opening a different row replaces the task in the pane without a push: the `navigate` intent gains `replace`. Back from a task opened in the pane closes it and does not leave the list.

When the width drops below 900 dp with a task in the pane, the task is pushed over the list, as the phone does. When it rises above 900 dp with a pushed task, the task moves to the pane. The route and the task page's own state (an open editor, its scroll) are kept because the web view itself is never reloaded, only resized.

### D4. Keyboard

A key event goes first to the focused native view. A native list uses Up and Down (move the focus between rows), Enter (open), Space (complete, with Undo) and Delete (the hold menu's delete, with its confirmation). Any key the native view doesn't use, and every key with Ctrl, Alt or Meta, is passed to the web view (`web.dispatchKeyEvent`), so the web app's shortcut registry handles it as in a browser: `q` opens quick add, `g i` goes to the Inbox, `/` opens search. The native list never defines a shortcut of its own beyond the four keys above, so the registry stays the one list of shortcuts and the help sheet stays true.

### D5. Resize, rotation and fold

The activity is resizeable (`tablet-shells`) and handles `screenSize|smallestScreenSize|screenLayout|orientation` itself, so a fold or a split-screen change does not recreate it. `onConfigurationChanged` asks the frame to lay out again (D1). The surfaces are not recreated, so a list keeps its scroll, the sidebar its folds, and the web view its page. Crossing 900 dp moves the task between pane and stack (D3).

### D6. Quick add on a tablet

From 600 dp the native quick-add sheet is a centred dialog 560 dp wide, anchored to the top third of the window, as the web dialog is on a tablet. Its content, parser and tools are unchanged (`native-quick-add`).

## Data model, size and budget

- Data model: none. No op field. Sidebar folds use the web sidebar's existing stores.
- Web first load: unchanged (the sidebar provider is in the lazy channel chunk). View budget: `sidebarView` under 4 ms of CPU for 220 projects, 60 labels and 30 views, recorded in `docs/performance.md`.
- Android: about 0.1 MB.
- Interface budget: the sidebar keeps at most 6 primary destinations (the sidebar's own limit), the list keeps the phone's chrome (at most 2 rows above the first item) and at most 7 properties per row, and the screen has at most 3 vertical scroll regions (sidebar, list, detail). The four keys of D4 are not shortcuts and do not enter the registry; every shortcut stays the web registry's.

## Risks / Trade-offs

- [The web task page at 360 to 500 dp looks like the phone's] → That is the intended look in a pane, and the web tablet layout's panel uses the same width. The layout check widths (744, 1024, 1180) are rendered with the pane in CI.
- [A key the web app expects never reaches it because a native view used it] → The native list uses only four keys, all without modifiers, and only while a row has focus. The web registry has no single-key shortcut on Up, Down, Enter, Space or Delete in a list that the native list does not do itself.
- [The sidebar view is large on accounts with many projects] → The view carries titles, colours and counts only, measured under the 4 ms budget, and is sent again only when the sidebar's model changes.
- [No Android tablet in the project] → Device checks run on the Pixel Tablet and Pixel Fold emulators and are recorded as such (umbrella "Device checks name the hardware"). A real tablet run is optional before `native-default`.

## Migration Plan

Behind Native screens. A tablet gets the tablet frame when the setting is on and the web app offers the `sidebar` view. Otherwise it shows the web app as today. Rollback: an app release whose `layout` returns `None` from 600 dp, as before this change.

## Open questions

- Decided 2026-12-12 without the emulator check, which the owner chose to skip: no fixed 768 dp threshold. The rail shows whenever the list would keep less than 400 dp beside the full sidebar (D1), as the web's 25rem rule; at 673 dp that is the rail. A device check that finds it cramped reopens this.
