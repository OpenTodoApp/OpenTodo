## Why

A user with a week that starts on Sunday reported that Today left out a weekly habit (once a week) and a 5-of-7 habit on Sunday, while the iPhone widget still showed the weekly habit on Saturday although its week was met, and display mode showed habits under Earlier with old dates. Three causes: Today's habits read a target habit's period from a Monday week whatever the person chose; the widgets (iPhone, Android, Apple Watch, which read the same publication) and display mode never left out a target habit whose period is met; and display mode dated a habit by its series date and placed it under Earlier, which the list and widgets stopped doing in #3482.

## What Changes

- Today's habits (the wide strip, the phone's Habits row and the native Today's Habits card) count a target habit's week from the person's first day of the week.
- The widgets' Today list and the Upcoming widget's Today lead leave out a target habit whose period is met, until the next period begins, while Habits is on.
- Display mode's Today does the same, lists a habit whose series date has passed under Today without a date, and never colours a habit as late.

Out of scope: the Habits screen and the server (`today_summary`), which already follow the rule; projected occurrences in Upcoming. No ROADMAP item: a bug fix.

## Capabilities

### Modified Capabilities
- `habits`: a target habit rests on every surface that lists today's habits.

## Impact

`web/src/lib/habits.ts` (`restingHabitIds`), `web/src/app/habits/TodayStrip.tsx`, `web/src/phone/components/TodayHabitsRow.tsx`, `web/src/app/surfaces/useTodayView.ts`, `web/src/lib/shellPublish.ts`, `web/src/app/display/DisplayScreen.tsx`. No schema, route, op or bridge change.
