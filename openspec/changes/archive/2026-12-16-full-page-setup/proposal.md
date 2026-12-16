# Proposal

## Why

The maintainer wants the first login to feel like arriving somewhere: a full page, a calm background, large type, a few plain sentences, and a short setup that ends by naming what was chosen and how to support the project. Today a new account gets two dialogs in a row (the owner's welcome note, then a three-step start guide in a sheet over the Inbox), and the guide asks for a task before it asks what the account is for.

## What Changes

- The first time an account opens the app, a **full-page setup** replaces the start guide: Welcome, How do you work?, What is it for? (four starts: Personal life, Work, Studying, Home and family, or just the basics), Turn on what you need (the default workspace's feature switches, preselected by the start) and It's all set (what was chosen, Buy me a coffee, Star OpenTodo on GitHub, sponsor on GitHub, Open OpenTodo).
- It is always drawn on one dark stage (the "Notte" look the maintainer chose), whatever the app's theme, with the person's accent.
- The owner's welcome note no longer opens on its own: the last step carries its support links. Settings → About still opens the note.
- "Add your first task" and the light or dark choice leave the first run: the Inbox's quick add and empty view teach the first task, Settings → Appearance keeps the theme. "Start with three sample tasks" moves to It's all set.
- Settings → You → How you work: the "Start guide" row becomes "Setup", and its button opens the setup again over the current screen.
- The sidebar's "Start guide · n of 3 done" entry still opens "Your first day", now a sheet of its own.

Out of scope: a new op, route or preference (the setup writes the existing `first_run`, `welcome` and `method_mode` preferences and the existing workspace switches); a light version of the stage; the family planner tablet app; the native apps' first run.

ROADMAP: advances "Onboarding" (the simple core, #2746, and feature discovery, #2750).

## Capabilities

### Modified Capabilities

- `first-run`: "Three-step first run" becomes "Full-page setup"; "Welcome note for the owner", "Sample tasks", "First-day checklist", "Plain words in the start guide" (now "Plain words in the setup") and "What else it can do" follow.
- `workspaces`: "Workspace features" names the setup where the owner turns the rest on.

## Impact

- `web/src/app/Setup.tsx` (new), `web/src/lib/setupPresets.ts` (new), `web/src/app/FirstRun.tsx`, `WelcomeDialog.tsx`, `WelcomeNote.tsx`, `WorkspaceFeatures.tsx`, `method/MethodModeChooser.tsx`, `method/HowYouWorkSection.tsx`, `Shell.tsx`, `index.css` (the stage), `lib/settingsCopy.ts`, the catalogs, tests and stories.
- No new op, route, setting or dependency. No **BREAKING** change.
