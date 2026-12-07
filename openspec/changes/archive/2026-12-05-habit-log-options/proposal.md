# Proposal

## Why

GitHub issue #2114: on a habit's page, checking in takes one press, but the tiny version is in the **⋯** menu, and so is Skip this day, which the person who filed the issue did not find. After the 1.11 redesign they asked again for "Log tiny" and "Skip" next to Check in. These are the three ways to log today, so they belong together where the person looks first.

## What Changes

- **Today's three choices side by side.** A habit's page shows a row at its top with **Check in**, **Tiny version** and **Skip** for the current occurrence. Tiny version shows while the day is not kept and the habit has no amount; its tooltip names the tiny version when there is one. Skip is Skip this day under a short label, so the three fit one line on a 360 px phone; its tooltip says "Skip this day". It shows on the same terms as before: due today or earlier, not kept, no target and no amount. Once the day is kept, the row shows only **Done today**, which takes the check-in back as before. An amount habit keeps **Add N**. A graduated habit shows no row.
- **Out of the header, out of the menu.** The interface budget allows two visible actions in a page header, so the row sits at the top of the page instead, on the desktop and on a phone. On a phone, Check in already sat in the page under the bar. Log the tiny version and Skip this day leave the page's **⋯** menu. The menu keeps Edit, Graduate or Resume, Open as a task, Stop tracking as a habit and Delete, plus Subtract and Set amount for an amount habit.
- Each button does exactly what its menu item did: the same writes, one Undo, offline, converging as before. No new op field, route, setting, shortcut or dependency. Not **BREAKING**.

Out of scope: the Habits screen's rows, the sheet on a phone row, Today's cards, the week board and the past-day menu, which stay unchanged. Also out of scope: Skip for target or amount habits, and logging a past day from this row.

Advances the ROADMAP "Habits area" (a calm place for habits that is easy to keep).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `habits`: "Habit page" shows today's log row (Check in, Tiny version, Skip this day), and the page's menu loses the two logging items. "Skip this day" names the page's row instead of its menu.

## Impact

- Web: `web/src/app/habits/HabitPage.tsx` (the row and the menu) and its tests in `habitsComplete.test.tsx`. Only existing catalogue strings are used.
- Docs: `docs/habit-days.md`, plus `changelog.d/Changed/habit-log-options.md`.
- Size: a few lines in a page that loads lazily.
