# Proposal

## Why

A person who moved from OmniFocus asked on 27 December 2026 ([#3727](https://github.com/OpenTodoApp/opentodo/issues/3727)) to choose which fields the task panel always shows, in what order, and to hide the ones they never use. Today an empty field hides behind **Add**, so a start date or a deadline on a new task takes extra clicks, and the panel looks different for every task because each shows only what it already has. OmniFocus lets people lay out its inspector; OpenTodo gives everyone the same layout.

## What Changes

- Settings → Appearance → Layout → **Task details** gains **Fields**: every task field in the person's order, each **Always**, **If set** or **Hidden**, with a drag handle (Alt+↑ and Alt+↓ on it), Move up and Move down, and **Reset** once the layout differs from the default.
- **Always**: the field shows on every task the person may change, in a quiet tone with its action while empty, and opens its editor like any other. **If set**: today's behaviour. **Hidden**: never offered in Add; a value it has still shows.
- The side panel's facet lines, the task page's facts and the phone's task page (the iOS and Android apps show the same page) follow the layout: Always fields shown, Hidden ones left out of Add, and the fields in the person's order.
- Add (and Add details on a phone) ends with **Customise fields…**, which opens the Fields card.
- The layout is a new synced field of the preferences row. Without it every surface is exactly today's.

Out of scope: a layout per workspace or per project, hiding the notes, subtasks, attachments or the conversation, moving them among the fields (#444), the fields of the list row and its hover actions (#3083), custom fields (they keep their own group), the quick add. No route, environment variable or dependency.

Roadmap: none (an enhancement of the task panel asked for by a user; within the scope rule of enhancements, bugs and multi-device).

## Capabilities

### Modified Capabilities

- `appearance-preferences`
- `web-app`
- `phone-ui`

## Impact

`internal/sync/ops.go` (one additive `user_prefs` field `task_fields`), a new `web/src/lib/taskFields.ts`, `web/src/app/task-detail/` (Facets, useTaskFacts, TaskFacts, AddFactMenu), `web/src/phone/screens/PhoneTaskPage.tsx`, Settings → Appearance → Layout → Task details. No native code: the apps' task page is the web phone page.
