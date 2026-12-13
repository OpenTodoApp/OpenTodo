# Design

## D1: A check item in the task's menu, kept on the device

The switch lives where the steps are: the task page's menu on a phone, right after Next task and Previous task, as **Arrows in the bar** with a check (a `menuitemcheckbox`). It is offered only while the page was opened from a list, the only time there is anything to step through.

On, the bar holds Back, then Previous task (arrow up) and Next task (arrow down), then the menu: the desktop page's icons and names, each a 44 px target, disabled at the list's ends. The menu then leaves out its Next task and Previous task, so nothing is offered twice, and the check item carries the place in the list ("4 of 10") that Next task carried.

The choice is stored in the device's meta table under `task.barArrows` (`true` while on; anything else reads as off).

Alternatives rejected:
- *A synced user preference* (the issue's second idea): needs a new `user_prefs` op field for one control of one phone screen; the other phone presentation choices are per device.
- *A row in Settings*: far from the bar it changes, and Settings → Appearance's synced rows say "on all your devices".
- *Bringing the arrows back for everyone*: phone-calm D2 chose the calm bar on purpose; this keeps it the default.
- *The place in the list in the bar too*: the bar is narrow next to a long list name; the place stays in the menu.

## Data model

None. One device meta key; no op, no sync, no server change. It works offline; each device keeps its own choice.

## Interface budget

Off: unchanged. On: two icon buttons in the bar, which already holds Back and the menu; no new row of chrome, no new shortcut.

## Size

No dependency; a few lines in the phone task page and the shared menu.
