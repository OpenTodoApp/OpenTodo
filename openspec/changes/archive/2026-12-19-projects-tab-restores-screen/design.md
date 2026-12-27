# Design

## D1. The router remembers the last Projects screen

The router already tracks every address it shows, including steps through history, and remembers the view before Focus the same way. It now also remembers the last Projects screen shown this visit: a project, or the top-level page. `projectsTabRoute()` answers where the tab goes: that screen when another one is current, and the top-level page from a project or the page itself.

Persisting it on the device was the other choice; it would need a stale-project and workspace answer for a screen the person may not have opened in days. A visit is what issue #3244 describes. A project deleted meanwhile shows the existing missing-project page, and tapping Projects again reaches the top level.

No data model impact; no dependency. Interface budget: no new chrome, no new shortcut; the tab keeps its place and name.
