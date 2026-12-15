## Why

Settings → Features shows two lists that overlap (pixari, 2026-12-15): the workspace's eight switches as tiles under "In this workspace", then the personal switches as rows under Planning and Tasks and notes. Habits is in both, the two control styles read as two different things, the groups are split by who a switch affects rather than what the feature is for, and the tile card has no inner padding, so the tiles touch its border.

## What Changes

- Settings → Features becomes one list of the usual setting rows, each feature once, in three groups by purpose: **Planning** (Calendar, Routines, Reviews, Objectives, Goals, Time sectors), **Work** (Focus, Time tracking, Energy levels, Billing with Billing snippets, Locations) and **Notes and habits** (Notes, Habits, Unlinked mentions, Formatting button).
- A workspace feature (Notes, Calendar, Routines, Reviews, Focus, Time tracking, Locations) gets a row like any other: icon, name, one line with Learn more, and a switch that writes the workspace's switch. Who can change it, offline and the demo follow the workspace rules as before; a row whose switch the user cannot change says "Set by the workspace owner".
- Habits is one row: on when the workspace allows Habits and the user's Habits preference is on. Turning it on also turns the workspace's switch on when it was off (for the owner and admins, online); turning it off changes only the user's preference.
- Every feature gets a Help screen id `features/<id>` on its guide, so each row's Learn more opens it.
- Settings → Workspaces → Features and the start guide's Add more keep their tiles.

Out of scope: the start guide (thread "Migliorare la guida iniziale" reworks Add more), what each feature does, the workspace switches' server rules, new features. ROADMAP: advances the settings simplification under "Simple core" (#2746).

No new op field, no new route, no new environment variable.

## Capabilities

### Modified Capabilities

- `settings-navigation`: "Features page".

## Impact

- Web: `app/FeaturesSettings.tsx`, `lib/settingsCopy.ts`, `app/settingsIndex.ts`, the strings in every locale, tests.
- Docs: `screens` of the seven feature guides gain `features/<id>`.
