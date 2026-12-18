# Design: native-default

## Decisions

### D1. Only a value nobody chose changes

The apps store the switch only when the person sets it (`frame-setting` from Settings). With nothing stored, `Prefs.nativeScreens` reads on; a stored value, on or off, is kept. So one step covers new installs and everyone who never touched the switch, and a person who turned it off keeps it off.

### D2. The way back stays

The switch keeps its place and works at once; the web app's own chrome is still there for it off.

## Risks / Trade-offs

- [A regression reaches everyone at once] → the switch, and a patch release; the skipped device rows in `mobile/AUDIT.md` stay listed to run.

## Interface budget

No change to any screen: the existing switch starts on.
