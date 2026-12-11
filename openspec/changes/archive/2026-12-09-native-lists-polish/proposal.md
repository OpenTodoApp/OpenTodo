# Native lists polish (Android)

A follow-up to `native-lists-android` and `native-quick-add`, from their device checks (`mobile/AUDIT.md`). Read the umbrella `native-surfaces` design for views (D2), intents (D3) and the promotion rule (D7).

## Why

With Native screens on, the native lists and the native quick-add sheet are fast, but the device checks found what they still leave to the web app or draw worse than it:
- **Inbox:** Process is missing.
- **Subtasks:** a parent's subtasks cannot be folded.
- **Projects:**
  - a project's header has no dot and no "% done";
  - a section has no "+";
  - the header's menu offers neither display options nor the board, timeline and calendar layouts.
- **Tab bar:** at 200% font "Upcoming" is drawn smaller than the other tab names.
- **Quick-add sheet:**
  - each keystroke redraws it about four times against the web field's two;
  - every recognised word is tinted in one colour;
  - it has no dashed Project and Label chips.

Native screens cannot be the default while a person meets these.

## What Changes

- **Inbox's Process.** While the Inbox holds tasks, the `list` view carries a header button, Process, that opens triage as the web page does.
- **Subtask folding.** A row with subtasks in a list that nests carries its fold: whether it is open, and the chevron's name. A `fold-row` task action folds or opens it where the web list keeps folds on this device, so the web list and the native list agree.
- **A project's header.**
  - The `list` view carries the project's dot colour.
  - Its subtitle is the phone header's line: "40% done", the members, Read-only, In maintenance.
- **A section's "+".** A section the person can add to carries the button's name. It opens the native quick-add sheet, whose line carries the section: the task is added to that section, as the web section's own add does.
- **The header's menu.**
  - Display options opens the web list's display panel over the native screen.
  - A project's menu offers its other layouts. Choosing one saves it as the web menu does, and the page shows that layout.
- **The tab bar at large font.** All tab names are drawn at one size: the largest at which every name fits.
- **The quick-add sheet.**
  - Each recognised span carries its colour, the web chip's hue, and the field tints it with that colour.
  - While the line names no project or no label, the preview carries dashed Project and Label chips. Tapping one opens that tool.
  - A keystroke redraws the field once, and a preview answer redraws it once.

Not **BREAKING**. Every new field is optional and every new task action is answered `invalid` by an older web app. No op field, no server change and no new environment variable.

## Out of scope

- Reordering rows and sections in the native lists, and drag to nest.
- Filters and the duration quick filters (they stay in the web list).
- Native boards, timelines and calendars: picking one shows the web page, as today.
- iOS (`native-lists-ios`).

ROADMAP.md: "Native surfaces", phase 3.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-surfaces`: the native lists' Process, subtask folding, project header, section add, display options and layouts; the tab bar's one size; the quick-add sheet's colours, placeholders and redraws.
- `native-shells`: the `list` view's and `quick-add` view's new fields, and the `fold-row` and `layout` task actions.

## Impact

- **Web:**
  - `web/src/app/surfaces/` (the list view, its parts and the quick-add view and host);
  - the channel host's task actions and sheets;
  - `collapsedRows.ts` becomes one store for every list on the page.
- **Contract:**
  - `ShellListView` gains `primary` and `mark`;
  - `ShellRowView` gains `fold`;
  - `ShellListSection` gains `add`;
  - `ShellTaskIntent` gains `layout`;
  - `ShellQuickAddLine` gains `section`;
  - `ShellQuickAddSpan` gains `color`;
  - `ShellQuickAddPreview` gains `placeholders`.
- **Android:**
  - `surfaces/list/` and `surfaces/add/`;
  - `frame/TabBar.kt` and `frame/Frame.kt`.
- **Size:** the web additions sit in the lazy channel chunk. Android: a few kilobytes.
