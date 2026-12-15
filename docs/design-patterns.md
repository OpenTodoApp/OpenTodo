---
title: Design patterns
summary: "Which pattern to use for a recurring choice on a screen: setting rows or tiles, the control for a setting, Close or Done, where an item goes, one place per setting and copy."
audience: developer
section: Internals
specs: [design-system]
screens: []
order: 32
---
# Design patterns

A new screen is put together from these patterns before anything new is drawn. Each entry is a choice that comes up again and again, the answer, and the building block that carries it. The [design system](design-system.md) lists the tokens and building blocks; the [interface guide](interface-guide.md) says how a screen is laid out; the [decisions](design-decisions.md) say why some of these were chosen. In the workbench, **Guide → Patterns** shows each one live.

A pattern is added here when a change or a decision creates one, in the same pull request, never ahead of need. A screen that needs a pattern this page does not have starts with a [proposal](contributing/design-workbench.md#proposing-a-design).

## Settings are rows, discovery is tiles

| Use | When | Building block |
| --- | --- | --- |
| A row | Anything a person turns on, picks or edits in Settings | `SettingsSection` and `SettingRow` with a control |
| A tile with one line | Choosing what to add, where seeing the options side by side is the point: the start guide's **Add more** and the sheet behind the sidebar's footer button | `WorkspaceFeatures` (`web/src/app`: app-level, not a kit building block; a second use would move it into `web/src/ui`) |

Never both for the same thing on one page, and never a tile in Settings.

## The control for a setting

| Control | When |
| --- | --- |
| `Switch` | It applies at once, on or off |
| `Checkbox` | It is one of several fields submitted together with a Save |
| `RadioGroup` | One choice among two to six; `cards` when each option needs a sentence, `list` when it does not |
| `SegmentedControl` | Two to four short options that switch a view in place |
| `Select` | A small fixed set too long for a radio group |
| Combobox | Choosing an entity (a project, a person, a label) |

A single control saves when it changes, without a Save button or a toast.

## Close or Done

A button that only dismisses a sheet, popover, panel or mode says **Close**. **Done** next to a task reads as "complete the task", so it is never used there; a button that confirms a choice says what it does (**Apply**, **Save**).

## Where an item goes in the sidebar

The top of the sidebar holds destinations: places a person goes to and works in, at most six. The footer holds what is about the app rather than the work: notifications, the button that shows what else OpenTodo can do, the account. A count or a nudge never becomes a destination row.

## One feature, one place

Each setting appears once, grouped by what it is for (Planning, Work, Notes and habits), never by where it is stored (workspace or account). Where the scope matters, it shows on the row: a disabled switch with who can change it, or the "This server" badge.

## Words on screen

No tagline, helper text or secondary label to explain a layout: if a screen needs one, the layout changes. Two lines are content, not helper text: a settings page's lead line and a setting row's description, both from the settings copy table and within its limits. A title or label has at most four words; a row's line at most 90 characters. The full rules are in [Copy](interface-guide.md#copy).
