# Proposal

## Why

Mode, theme and accent follow the account to every device. Someone with an e-ink tablet, a laptop and a phone wants Graphite on the tablet, where colours turn into muddy greys, and a colourful theme everywhere else; today choosing it on one changes them all (GitHub issue [#4025](https://github.com/OpenTodoApp/OpenTodo/issues/4025)).

## What Changes

- Settings → Appearance → Colours gets a switch, **Own colours**, marked **This device**, off by default. While it is on, Mode, Theme and Accent on that page belong to this device: they are read from and written to the device only.
- Turning it on starts from the account's colours, so nothing changes until something is chosen. Turning it off brings the account's colours back.
- A device with its own colours keeps them in every workspace, over a workspace's own themes.

## Out of scope

- Density, task rows and the other Appearance choices, which still follow the account. Text size and the background picture are per device already.
- Managing another device's colours from this one.

Not on ROADMAP.md: asked for by a user in #4025. No new environment variable, no op-log change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `appearance-preferences`: mode, themes and accent can belong to one device.
- `themes`: a theme choice made on a device with its own colours stays on it.
