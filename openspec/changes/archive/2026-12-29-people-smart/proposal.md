# Circles that fill themselves

## Why

"Friends in Berlin I have not heard from in three months" takes a look at every page today, or a circle kept by hand that is wrong a week later. The maintainer asked for lists that keep themselves on 2026-12-29.

## What Changes

- A circle's people are picked **By hand**, as now, or **By conditions**: those who meet its conditions. The conditions are being in another circle, living in a place, not being in touch for some time, having something open and a birthday soon.
- Such a circle stands among the others under **Circles** and says its conditions under its name.
- The same in the API, `ot people circle` and for AI apps.

## Impact

- Specs: `people`. `circle.rule` is a new content field, encrypted like the name (merged on its own); a client from before keeps it and shows such a circle empty.
- Out of scope: conditions on labels of one's own, "or" between conditions, a notice when somebody joins.
- ROADMAP.md: People.
