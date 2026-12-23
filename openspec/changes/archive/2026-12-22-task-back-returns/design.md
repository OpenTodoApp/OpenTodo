## Decisions

**D1. The `navigate` intent opens a task through the trail.** A native list sits over its own web page, so `openTaskPage` finds the address, the name and the order there. The shells do not change. Rejected: a `from` in `ShellNavigate`, a second source for what the page already knows.

**D2. A widget names its list in the address.** `/today?task=<id>` already opens a task over Today (`web-app` "Task page"). iOS links are the list's own link with a `task` query (`opentodo://today?task=<id>`), Android passes the list's path with the row. Rejected: a new parameter for the way back.

**D3. The history entry keeps the way back.** The page's entry already carries a stamp; it now holds the list's address, name and scroll too, which a reload keeps. The list's order is left out, since it can be long and stale, so a reloaded page shows no place in the list.

Data model, image size and memory: no change. Nothing here needs a connection.
