## MODIFIED Requirements

### Requirement: Design workbench
The repository SHALL include a design workbench that runs locally with one command. It SHALL show the foundations (colours with their resolved values and measured contrast, the tone scale, the border steps, the derived accent steps of every theme, the type scale including the display step, spacing, radii, elevation, and motion including the spring curve and the moment) and SHALL have a story for every shared UI primitive and pattern, in light and dark. It SHALL offer a switch over the shipped interface languages (OpenSpec `localization`). The workbench SHALL be a development tool only and SHALL add nothing to the shipped app or server. The width switch SHALL set the real viewport width that the visual gate uses, so a breakpoint-dependent layout renders as it is captured. In side-by-side mode, an overlay opened from a frame SHALL render in that frame's theme. Every shared primitive with variants SHALL take its variants as arguments, and its page SHALL show its props. The stories SHALL be listed in an explicit order: Introduction, Foundations, UI, Screens, Settings, then Phone.

#### Scenario: Contributor opens the workbench
- **WHEN** a contributor runs the workbench command in `web/`
- **THEN** a local site opens listing Foundations and every shared component, each viewable in light and dark and at phone and desktop widths

#### Scenario: Production build untouched
- **WHEN** the production web app is built
- **THEN** no workbench code or dependency is included in the output

#### Scenario: Story in German
- **WHEN** a contributor switches the workbench language to German on the settings-section story at phone width
- **THEN** the story renders with the German catalog and its layout is unchanged except for text length

#### Scenario: Colours story shows what is measured
- **WHEN** a contributor opens the Colours foundation in dark mode
- **THEN** each swatch shows its resolved colour and the measured ratio of every pair it takes part in, and a derived accent step is shown for each of the eight themes

#### Scenario: Phone width is the real phone layout
- **WHEN** a contributor selects Phone 375 on a story whose layout changes at the 640 px breakpoint
- **THEN** the story renders with the viewport at 375 px, the same layout the visual gate captures at 375 px

#### Scenario: Dialog in side-by-side mode
- **WHEN** a contributor opens a dialog from the dark frame in side-by-side mode
- **THEN** the dialog renders with the dark theme's tokens, not the light ones

#### Scenario: Variant controls
- **WHEN** a contributor opens the Button page's Controls panel
- **THEN** the variant, size and disabled state can be changed there and the rendered button follows

### Requirement: Accessibility gate on stories
CI SHALL run an automated accessibility audit on every workbench story in light and dark. It SHALL fail on any serious or critical violation. The rule set (WCAG tags and the impacts that fail) SHALL come from one module that both the CI gate and the workbench's accessibility panel read, so the two cannot disagree. The gate SHALL report the number of entries in `scripts/ux-audit/focus-exempt.json` and SHALL fail when that number is higher than the `max` recorded in the same file, which a change that removes an entry lowers. A contributor SHALL be able to run the gate for one story, named by its id, without the full run.

#### Scenario: Button without an accessible name
- **WHEN** a story renders an icon-only button without an accessible name
- **THEN** the UI check fails and names the story, theme and rule

#### Scenario: Panel and gate agree
- **WHEN** a contributor changes the WCAG tag set in the shared rule module
- **THEN** the workbench's accessibility panel and the CI gate both apply the new tag set without a second edit

#### Scenario: Focus exemption added
- **WHEN** a change adds an entry to the focus exemption list without raising its recorded count
- **THEN** the gate fails and names the added element

#### Scenario: One story checked
- **WHEN** a contributor runs the accessibility gate with the story id `screens-task-list--inbox-split-selected`
- **THEN** only that story is checked, in light and dark

### Requirement: Visual regression gate on stories
CI SHALL capture every workbench story in light and dark at 375 px and 1280 px wide and compare it with baselines. It SHALL fail when the difference exceeds a small threshold and report a diff image. Contributors SHALL be able to update baselines with one documented command. The baselines SHALL live outside main's history, on one branch that is replaced on every change; a pull request SHALL carry only the baselines it adds or changes, which the check lays over that set and which move to the branch once the pull request merges. A story SHALL declare, through its own tags (the mechanism that already carries `no-visual` and `desktop-only`), that it must load fresh for each theme (`reload-per-theme`), and a tolerance tighter than the default when it needs one (`tight-tolerance`); no list outside the story SHALL name it. A contributor SHALL be able to run the visual gate for one story, named by its id, without the full run.

#### Scenario: Unintended visual change
- **WHEN** a change alters the padding of the shared button and baselines were not updated
- **THEN** the UI check fails and attaches the before, after and diff images for each affected story

#### Scenario: Intended visual change
- **WHEN** a contributor intentionally changes a component and runs the baseline update command
- **THEN** only the new or changed baselines are written for the pull request and the UI check passes

#### Scenario: Merged baselines leave main
- **WHEN** a pull request with new or changed baselines merges
- **THEN** the baselines branch is replaced with a set that includes them, they are removed from main, and main's history does not gain a copy of the other baselines

#### Scenario: Full refresh
- **WHEN** a maintainer regenerates every baseline on main
- **THEN** the baselines branch is replaced and main's history does not change

#### Scenario: Story declares a reload
- **WHEN** a story's theme changes its layout and the story sets its reload parameter
- **THEN** the gate loads that story fresh for each theme, and no central list needs an edit

#### Scenario: One story captured
- **WHEN** a contributor runs the visual gate with the story id `ui-button--variants`
- **THEN** only that story is captured, at both widths and both themes, and compared with its baselines

## ADDED Requirements

### Requirement: Stories declare their own check options
A story SHALL declare the options the checks need through its tags, next to the story: `reload-per-theme` when it must load fresh for each theme (with the reason in a comment), and `tight-tolerance` when it needs a threshold tighter than the default. A story with neither SHALL be checked with the default options. The checks SHALL read these tags from the built index and SHALL NOT keep a list of story ids for them.

#### Scenario: Default story
- **WHEN** a story declares no check option
- **THEN** the visual gate captures it in-place for the second theme and applies the default threshold

#### Scenario: Story needs a tighter threshold
- **WHEN** a small component story is tagged `tight-tolerance`
- **THEN** the visual gate applies the tighter threshold to that story only

### Requirement: Workbench sidebar and docs
The workbench SHALL enable autodocs for every story through the preview's global tags, so each shared primitive's page shows its props. The Introduction story SHALL name the in-repo guide (`docs/design-system.md`) by path and SHALL NOT link to a fixed external URL, so a fork's workbench points at the fork's files.

#### Scenario: Props on a primitive page
- **WHEN** a contributor opens the Button page
- **THEN** the page lists the component's props with their types and defaults, without a story being written for them

### Requirement: Interaction states are shown in stories
A primitive with interaction (a menu, dialog, picker, toast, or the tooltip) SHALL show each interaction state it has in a story, and where the story can run the interaction, the story SHALL do it through a play function. The unit tests for that primitive SHALL import the same stories with the workbench's composition helper instead of re-declaring their fixtures, so one story is the source of both the workbench and the test.

#### Scenario: Picker state in the workbench and the test
- **WHEN** a contributor changes the empty state of the smart picker story
- **THEN** the picker's unit test renders the changed state, and the workbench shows it, with one edit

#### Scenario: Interaction runs in the workbench
- **WHEN** a contributor opens the Menu story with a play function that opens the menu
- **THEN** the menu opens by itself and the accessibility gate checks it open

### Requirement: Clock use in stories
Story code SHALL NOT measure elapsed time with `Date.now()` or `new Date()` differences, because the workbench freezes the clock. Elapsed time SHALL be measured with `performance.now()`. A lint rule SHALL fail on a `Date.now()` subtraction in a story file or a file under `web/src/app/stories`.

#### Scenario: Timer story measures with performance
- **WHEN** a story needs to show how long an action took
- **THEN** it measures with `performance.now()`, and the lint rule passes

#### Scenario: Date subtraction in a story
- **WHEN** a story computes `Date.now() - start`
- **THEN** the lint step fails and names the file and line
