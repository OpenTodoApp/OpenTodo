# Design: native-default

## Decisions

### D1. Only a value nobody chose changes

Each app stores whether the person ever set the switch. Release A defaults to on only where nothing is stored; release B also flips a stored default that the person never set. A value the person set is never changed.

### D2. The way back stays

The switch keeps its place and works at once. A crash or a blank native list within 10 s of a launch turns native screens off for that launch only and records it for the next tester report (the cold start already falls back to the page).

## Risks / Trade-offs

- [A regression reaches everyone at once] → two releases, A then B, and the switch.
