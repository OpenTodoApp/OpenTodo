# Design: native-lists-polish

## Context

`native-lists-android` and `native-quick-add` shipped native Inbox, Upcoming, project and label lists and a native quick-add sheet on Android. Their device checks (`mobile/AUDIT.md`) left the gaps the proposal lists. Each decision below keeps the rule of the umbrella change: the web app decides, through views and intents, and Kotlin draws. Every new field and action is optional, so an older web app or an older shell keeps working.

## Goals / Non-Goals

**Goals:**
- The native lists offer what the phone's web lists offer in the header, the rows and the sections.
- The quick-add sheet tints and offers what the web sheet does.
- Each keystroke costs the sheet one redraw of its field.

**Non-Goals:**
- Native reorder.
- Filters.
- Board, timeline and calendar layouts.
- iOS.

## Decisions

### D1. Process is the view's header button

`ShellListView.primary` (`label`, `icon`, `route`) is a button the header draws before its menu, and a tap opens the route as a row opens a task. The Inbox sets it while it holds tasks, to the triage route, with the phone bar's words. On a phone the web page shows Process as a bar button and not in the menu, so the native header does the same.

*Rejected:* a menu item. It would hide the Inbox's main action one tap deeper than on the web.

### D2. Subtask folds are the web list's folds

`ShellRowView.fold` (`open`, `label`) appears on a row that has subtasks where the list nests them foldably: `ListRow.hasChildren` under the list model's `tree`. A collapsed parent's subtasks are already absent from the rows.

The chevron sends the task action `fold-row` with the row's id and `open`. The host writes it through `toggleCollapsed(id, !open)`, the same per-device set the web rows use.

`useCollapsedRows` becomes one store with subscribers (`useSyncExternalStore`), so the channel host's list model and the web list see one fold at once. Two hooks holding their own copy was a latent bug on the web too.

### D3. A project's header reads as the phone's

`ShellListView.mark` is the project's colour, for a dot before the title. The subtitle is the phone header's line, built by one function both share (`projectMeta`, from `ProjectHeader`):
- progress as "{n}% done";
- the member count;
- Read-only;
- In maintenance.

The day's briefing keeps its place on Upcoming. The Public badge needs the server and stays web-only.

### D4. A section's "+" opens the native sheet with the section

`ShellListSection.add` is the button's name ("Add task to {section}"). It is set for a project's own sections and its "No section" group while the person can edit, as the web `SectionHeader` offers it.

The frame opens the native quick-add sheet with the list's route and `ShellQuickAddLine.section`. The quick-add intent passes the section as the web sheet's opening context (`QuickAddSheetRequest`, from unify-phone-task-add), so `section_id` holds while the parsed project is still the route's project, the same rule as `SectionQuickAdd`. The web section's inline row is not reproduced: the sheet is the native way to add.

### D5. Display options and layouts are menu items

- **Display options.** The header menu gains Display options, a `sheet` action with `sheet: 'display'` (already in `ShellSheet`). The channel host's `openSheet` calls `requestDisplayOptions()`, which the mounted web list's panel answers. The frame shows the page while the panel is open, as it does for selection.
- **Layouts.** A project's menu gains its other layouts as the web phone menu names them. Each is a `layout` task action with `ShellTaskIntent.layout` (`board`, `timeline` or `calendar`). The host saves it with `saveViewMode`. The view then turns `native: false` and the page shows that layout. Choosing List again from the web page brings the native list back.

### D6. The tab bar's names share one size

At large font each name used to step down on its own, so the longest ("Upcoming") ended smaller than the rest. The bar now measures every name at the capped scale, in its own cell's width less the inset, and draws all of them at the largest step at which every name fits on one line.

### D7. The quick-add tint and placeholders come from the view

- **Tint colour.** `ShellQuickAddSpan.color` is the hex of the chip's hue (`CHIP_HUE`, the palette's solid). The field draws it at the soft strength the web's `--hue-soft` uses, in light and dark.
- **Placeholders.** `ShellQuickAddPreview.placeholders` lists `project` and `label` while the line sets neither, each with the tool's name. A tap opens that tool's menu, where the web field starts a `#` or `@` token and opens its suggestions. The native tool menu is the same list.

### D8. One redraw per keystroke

- The surface is `@Stable`.
- The preview and its remapped spans are one state value, written once per answer.
- The field, the chips and the tools read state in their own scopes, so a keystroke redraws the field. The chips and tools redraw only when the preview changes.
- The tint is remembered per spans and colours.

Verified on the OnePlus 6 with `gfxinfo` against the 4 frames per keystroke measured in `native-quick-add`.

## Risks / Trade-offs

- **The fold store becomes global per page.** Both hooks already read and wrote the same device key, so behaviour only gets more consistent.
- **Older web app with a newer shell.** The new fields are absent and nothing new is drawn.
- **Newer web app with an older shell.** The shell ignores fields it does not know (the contract's additive rule), and the new menu items send actions it passes through unchanged.
