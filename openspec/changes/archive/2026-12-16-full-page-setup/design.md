# Design

## Context

The start guide (first-run "Three-step first run", start-guide-discovery) is a sheet over the Inbox: add a task, Add more (the workspace switches), How you work with light or dark, then "Your first day". The owner sees the welcome note before it. The maintainer asked for a first login that is a full page with a strong look, in this order: welcome, nice sentences, how you work, a few presets, the feature switches with only the core on, then "it's all set" with Buy Me a Coffee and GitHub Sponsors, then the app.

## Decisions

### D1. One full page, five steps
`Setup` is a modal `role="dialog"` that fills the viewport (fixed, `z-overlay`, the app behind it inert through `useOverlay({ blocking: true })`), with its own header (the brand mark, a step indicator, Skip setup), one step in the middle and a footer (Back, the primary button). Steps: `welcome`, `work`, `preset`, `features`, `done`. A person who cannot change the default workspace's switches (not its owner or an admin) skips `preset` and `features`. Every way out (Skip setup, Escape, Back in the browser, Open OpenTodo, the sample tasks) finishes a setup that opened on its own: `first_run` = `done` and `welcome` = `seen`, ordinary ops.

### D2. The stage: "Notte", always dark
The maintainer compared three looks on a design canvas (Alba: warm paper with a serif display; Notte: night blue with a dot grid and an accent glow, tight Inter; Carta: a ruled notebook with Fraunces) and chose **Notte**. The stage carries `data-theme="dark"`, so the app's dark tokens apply inside it whatever the theme; `.setup-stage` in `index.css` draws the ground (a night blue, a 28 px dot grid, a glow mixed from `--ot-accent`), `.setup-display` the large headings (650, −0.035 em), `.setup-card` the large choice cards. No web font is added: the bundled Inter is the display face. The large method cards (`MethodModeChooser large`) keep each title on one line: they sit side by side from 1024 px and stack below it.

### D3. Starts preselect, nothing is written until the person moves on
`lib/setupPresets.ts`: Personal life (Calendar, Notes, Habits), Work (Calendar, Notes, Focus, Time tracking, Reviews), Studying (Calendar, Notes, Focus, Habits), Home and family (Calendar, Routines, Locations, Habits), and "Start with just the basics" (Calendar). A new account preselects Personal life, as on the canvas the maintainer approved; a reopened setup preselects no start and begins from the workspace's switches. Picking a start replaces the switches of the next step. Each start names the features it turns on, so the choice is never a surprise.

### D4. The switches are a local choice, written in one PATCH
`WorkspaceFeatures` gains `chosen`/`onToggle`: in the setup the tiles follow the choice and write nothing. Continue on Turn on what you need sends the differences in one `PATCH /api/v1/workspaces/{id}` (`featureChanges`); unchanged switches send nothing. Offline, the tiles are disabled under the existing line and Continue writes none. "How you work" is written when leaving its step, as before (Simple lists stays preselected).

### D5. The welcome note folds into It's all set
The note's first opening and the setup would show the same links twice, one dialog after another. It's all set carries Buy me a coffee, Star OpenTodo on GitHub and the sponsor link (the note's own components and strings); finishing the setup writes `welcome` = `seen`. The note stays in Settings → About. It is shown to every new account, not only the owner: the links are plain links and load nothing.

### D6. What stays
"Your first day" (the checklist) is reached from the sidebar entry as before, now in its own sheet; its "Add a task" goes to the Inbox. Settings' row becomes "Setup" ("Welcome, how you work, a start and your features.") and opens the setup over the current screen, writing nothing until a step writes. The sample tasks are offered on It's all set while the offer is untaken and the setup unfinished.

## Data model

None: the existing preferences `first_run`, `welcome`, `method_mode` and the workspace `features` map. No op field.

## Interface budget

The setup is a full-page overlay, not a list screen: no list chrome, one vertical scroll region (the page), no new shortcut, no sidebar destination. Its proposal was the design canvas (three looks, the chosen one in `docs/design-decisions.md`); the stories are `Screens/Setup` (one per step). Patterns used: choice cards (radio groups of cards), feature tiles with one line (`docs/design-patterns.md`).

## Size

No dependency. `Setup` loads in the first-run chunk (`FirstRun` is already lazy in the Shell).

## Risks

- A person who wanted a light first impression gets the dark stage once; the app follows their theme from then on.
- Translations are drafts for review by each language's speaker.
