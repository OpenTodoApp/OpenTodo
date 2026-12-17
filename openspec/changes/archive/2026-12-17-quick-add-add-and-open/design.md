# Design: add and open from a list's quick add

## D1. One key, the existing open path

`QuickAdd` already takes `onAddAndOpen`, which the command bar passes for Shift+Enter. The line now also reads Ctrl/⌘+Enter (without Shift) as add and open whenever the screen passes `onAddAndOpen`, and the notes field forwards the same key. Without `onAddAndOpen` the key adds as Enter does, as before.

A list passes `onAddAndOpen`: the task is created exactly as with Enter (the view's defaults, the add position, a reusable list's reuse), an `o` anchor still places it, and then `setPanelTaskId` opens it: docked in the side panel on a page that keeps one, otherwise the task's page, as every other open does. The out-of-sight note and the "Added to …" note are skipped, since the task is in front of the user. A section's add row does the same.

Ctrl/⌘+Enter was chosen over Shift+Enter because the line keeps Shift+Enter for the notes (quick-add-notes D2); the command bar's Search mode already uses Ctrl/⌘+Enter for "add what you typed as a task", which in Add mode now also opens it.

## Data model

None: the same create op as Enter. Offline and convergence unchanged.

## Interface

No new control or text on screen. Within the interface budget: no chrome, property or scroll region added; one shortcut registered (`quickadd.add-open`), checked by the registry's conflict test.
