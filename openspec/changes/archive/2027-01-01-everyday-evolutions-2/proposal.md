## Why

Three small requests about repeating tasks and habits, each making something that exists easier to reach: skipping an occurrence needed the task panel (#4062), counting a repeat from its completion needed typing "after completion" (#4148), and Today's habit pills left out the time a habit has (#4056).

## What Changes

- The row menu (right-click, long press, and the phone's More actions) offers Skip this occurrence for one open repeating task.
- Under an interval rule the Repeat field has a checkbox, Count from the day it's completed, which adds or removes "after completion".
- A habit pill on Today shows the habit's time before its title.

## Capabilities

### Modified Capabilities
- `recurring-tasks`: Skip from the row menu; the after-completion checkbox.
- `habits`: the time on Today's pill.

## Impact

Web app only: no server, op schema, route or setting change. One new string in every catalog.
