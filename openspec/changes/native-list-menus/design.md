# Design

## Context

A native list (`today` and `list` views) stands in for the web list, which stays mounted under it. The web app shows a sheet over the native screen by opening it in the web list and reporting `covered`, so the native screen steps aside (native-today-android D5): Select, Display options and Move to project already work this way.

## Decisions

### D1. More options opens the web list's own menu

The last item of each native list's menu is More options (`task` action `menu`). The web app asks the page's header for its menu (`requestPageMenu`), and `PageActions`, which draws every header's actions once (the phone bar, a tablet's row), opens the first menu it holds: the page's own (a project's, a label's, the Inbox's) or else the overflow (Today, Upcoming). The menu is an overlay, so the native screen steps aside and the web menu shows as on the phone.

Rejected: sending each web menu item as a native item. The web menus hold submenus, checks, pickers and dialogs built from live state; copying them into the contract would double every menu and drift from the web one. Today's Display options is the one item added natively, as the other lists have it.

### D2. A section's menu and Add a section

A section the person can edit carries `menu`, a `ShellRowAction` whose `task` is `section-menu` with the section's id; the shells draw it as an ellipsis button after the heading's add, named by its label. The web heading with that id opens its menu (`requestSection(id, 'menu')`). A project the person can edit has Add a section in its native menu (`add-section` with the project's id): the web list's Add section opens its name field.

### D3. Typing in the web list covers it

Rename and Add a section close their menu into a field of the web list. The page reports `covered` while a text field inside the list page (`[data-phone-screen="list"]` or `[data-page-body]`) has focus, and reports uncovered 150 ms after the last cover ends, so a menu that closes into a field does not flash the native screen.

### No capability

The new `action` values travel inside the view: a shell sends a `task` intent back as it came (`action` is a string, not a closed list), so an installed app gets More options and Add a section with no update. `menu` on a section is an optional field that older shells ignore. Nothing needs gating.

## Interface budget

No new row: one item at the end of an existing menu, one icon on a section heading where the web heading has the same menu button.

## Data model

None: every write is the web menu's own.
