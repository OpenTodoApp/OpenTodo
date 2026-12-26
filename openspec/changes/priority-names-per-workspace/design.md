# Design: priority-names-per-workspace

## D1. One additive field, an object of overrides

`user_prefs.workspace_priority_names` (kind string, default `""`, `Content: true`) holds `{"<workspace id>": ["<p1>", "<p2>", "<p3>", "<p4>"]}` as JSON, the shape `calendars_hidden` uses (calendars-per-workspace D1). An empty string in a slot inherits the general name (`priority_name_<n>`), which in turn falls back to the default. A workspace with four empty slots is dropped from the object; `""` when no workspace has a name.

It is content (user-written text), so an encrypted account encrypts it like `priority_name_1`…`_4` (priority-names D7): the generated `e2ee.ContentFields` lists it. A locked device, or a value this device cannot decrypt, reads as no overrides.

Reading (`readWorkspacePriorityNames`) accepts only an object whose values are arrays; each slot that is not a string reads as empty, and the stored value is kept as it is. Each name is shown as the general names are: one line, trimmed, cut to 24 characters with an ellipsis.

Writing rebuilds the whole object from the row the device holds, changes one workspace's slot (or the four, on Reset), copies the other workspaces' entries unchanged, sorts the keys and drops all-empty entries. It is one field, so two devices that rename at once in different workspaces converge on the later write (last-writer-wins), like `calendars_hidden`; renaming is rare and visible, redone in a moment. One field per workspace and level would need a dynamic schema, which ops do not have.

Ids of deleted workspaces match nothing and are ignored.

## D2. Which names apply

`DateTimePrefsProvider` reads the workspace state and publishes, as today, one snapshot of four names: for each level the current workspace's override, else the general name, else "" (the default). In All workspaces (and before the workspace is known) the general names apply. A workspace switch, a rename or a sync re-renders exactly as a general rename does today (priority-names D3), through the provider's key.

The snapshot stays a single module value: every helper (`priorityName`, `priorityShort`, `priorityAccessibleName`, …) is unchanged, so every place listed in the priority-names spec follows without edits.

## D3. Where they are set

A **Priorities** card in Settings → Workspaces → a workspace → General, after "Show in All workspaces", the page's other personal choice. It is the `PrioritiesView` of Settings → General → Priorities with two differences: each field's placeholder is the name it inherits (the general name, else the default), and Reset empties only this workspace. It shows for every member, whatever their role, because the names are personal. No helper text: the placeholder shows what an empty field means. It shows only when the person has two or more workspaces, like "Show in All workspaces"; with one workspace the general card is all they need.

The card is a copy of an existing card on an existing settings page: no new pattern. Its place agrees with the per-workspace appearance section (GitHub issue 3478) being designed for the same page.

## D4. Interface budget

Settings only: no row of chrome above a list, no task property, destination, scroll region or shortcut is added. The Priorities card in General is unchanged.

## D5. Size

No dependency. A few dozen lines in `priority.ts`, a small write helper and one card reusing an existing view.
