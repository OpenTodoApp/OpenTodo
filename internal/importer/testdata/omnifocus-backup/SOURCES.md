# OmniFocus backup fixtures

Written by hand; no real backup was available. The layout (a package of `00000000000000=…zip` and dated
`<yyyyMMddHHmmss>=…zip` transactions, each holding `contents.xml` in the
`http://www.omnigroup.com/namespace/OmniFocus/v2` namespace, with `op` attributes) and the element names follow the
community notes at https://github.com/tomzx/ofocus-format (branch 2.0) and Omni's manual and forum. Tags as
`task-to-tag` records and `planned` dates follow OmniFocus 3 and 4.7; floating dates (no `Z`) follow OmniFocus 3's
floating time zones. All text is invented.

- `contents.xml`: a master transaction alone: tags (one nested), nested folders, projects (active, on hold, single
  actions, done), actions in rank order that differs from document order, an action group, repeats (fixed weekly,
  monthly, daily from completion, one rule OpenTodo cannot express), a done and a dropped action, Inbox actions with
  a planned date.
- `backup.zip`: `OmniFocus 2026-01-06 090000.ofocus-backup/` compressed as Finder does: the same master, a dated
  transaction that updates one action, deletes another and adds a third, a `.client` file and a `__MACOSX` entry.
  The dated transaction is stored first in the ZIP so the order must come from the names.

Replace both with a sanitised real backup when one is available.
