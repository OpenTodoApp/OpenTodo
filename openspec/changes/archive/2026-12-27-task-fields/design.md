# Design

Prototype: canvas https://claude.ai/artifact/V1pRy1HnRqwmqQ4Y9EviL1 (variants A Settings list, B edit in the panel, C pins in Add). The maintainer chose **A** on 27 December 2026. Patterns used from `docs/design-patterns.md`: the settings card with a reorderable list (as "Primary destination order"), the segmented control, the Add menu.

## D1 The stored layout

`user_prefs.task_fields` is a string: a comma-separated list of field ids in the person's order, each with an optional mode prefix, `+` for Always and `-` for Hidden, bare for If set (`+start,+do,+deadline,+labels,project,…,-energy`). Empty means the default of D3. The ids are `do`, `sector`, `start`, `deadline`, `reminder`, `repeat`, `priority`, `estimate`, `energy`, `assignee`, `blocked-by`, `location`, `labels`, `project`, `section`, `parent`. On read, an id that is unknown or repeated is ignored and kept in the stored value; an id the value lacks follows the listed ones in the default order with the default mode. Settings writes the whole list, or empty when it equals the default.

It is a setting, never content: not encrypted (like `tab_bar`). Written through `mutate()` offline, converging by last-writer-wins on the whole string; included in the export. Additive field: older clients ignore it and keep it.

## D2 What follows from other things is not a field

Blocks, the origin, the completion time, a desk request's status and requester and the tracked time follow from other tasks or the task's source: they keep today's place and are not in the list. Custom fields keep their own group.

## D3 The default

The default is today's phone page: Do, Reminder and Project Always, everything else If set, in the desktop column's order (Do, Time sector, Start, Deadline, Reminder, Repeat, Priority, Estimate, Energy, Assignee, Blocked by, Location, Labels, Project, Section, Parent task). With nothing stored, each surface draws exactly what it draws today, including the side panel and the desktop task page, which show no empty Reminder: the default only matters once the person changes something, and from then on the same layout holds on every device.

## D4 Surfaces

- Side panel (facet lines): an Always field without a value is a revealed part, the faint placeholder the Add menu already makes ("Deadline"). Parts inside a line follow the order; the lines Where, When, How, Labels and Who follow the order of their first field (Where, When and How are still always drawn). With nothing stored the panel is unchanged.
- Task page (facts column): with a stored layout, the facts read as one group in the person's order instead of four; Always fields are rows in their quiet tone.
- Phone task page: Always replaces the fixed Do, Reminder and Project; with a stored layout the rows are one card in the person's order.
- A field that does not apply is never drawn as Always (Energy with Energy levels off, Location with Locations off, Time sector with sectors off, Assignee where the account cannot assign, Section in a project without sections). A reader sees only set fields, as today.
- Hidden: the field is not offered in Add; its list key (`d`, `Shift+N`, `b`, `e`) still reveals it, since a key is an explicit ask.

## D5 Settings

The Fields card sits in Task details after Open tasks and Click a task to. Each row: drag handle (Alt+↑/↓ announced), the field's name, a segmented control Always / If set / Hidden, and a menu with Move up and Move down. Reset clears the stored value. Every field is listed whatever the current workspace's features, since the layout is the account's.

Interface budget: no chrome is added to any list; the default panel shows the same at most seven properties; Always fields beyond seven are the person's own choice. No new shortcut.

## D6 Customise fields…

Add, on the panel, the task page and the phone, ends with Customise fields… (after the attach choices), which opens Settings → Appearance → Layout at the Fields card.

## Data model, size

One additive string field on `user_prefs`. No dependency; the first-load cost is one small module (taskFields.ts, read on the task surfaces); the Settings card loads with Settings.
