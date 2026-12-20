# Quick add: a reminder by touch

## Why

A reminder can be typed in quick add ("remind me 1 hour before") and shows as a reminder chip, but no quick add has a control for it: the phone's sheet offers Date, Priority, Label, Estimate, Project, Energy and Notes; a list's line offers Date, Priority, Project and Label; the native sheets draw the engine's tool list (Date, Priority, Project, Label). On a phone a person who does not know the words cannot set a reminder while adding a task (#3059).

## What Changes

- Quick add gains a Reminder tool, a bell after the date tool, on the phone's sheet, in a list's quick add line and, through the engine's tool list, in the native sheets: one row of one-tap presets and Custom… (alternative A of the proposal `Proposals/quick-add-reminder`, chosen 2026-12-18; design D1).
- A pick writes reminder words into the line ("remind me 1 hour before"), as the Date tool writes date words: the parser, the reminder chip and the saved task stay the one model.

Not **BREAKING**: no op schema change; the bridge's quick-add tool ids gain one value (additive), in contract version 2, and older shells are not sent it (design D4).

## Out of scope

- Location reminders, and editing a task's reminders outside quick add.

## Capabilities

### Modified Capabilities
- `natural-language-capture`: adds "A reminder from quick add's tools".
