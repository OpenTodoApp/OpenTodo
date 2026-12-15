## MODIFIED Requirements

### Requirement: Design workbench
The repository SHALL include a design workbench that runs locally with one command. It SHALL show the foundations (colours with their resolved values and measured contrast, the tone scale, the border steps, the derived accent steps of every theme, the type scale including the display step, spacing, radii, elevation, stacking layers, breakpoints, the focus ring, safe areas, page spacing, and motion including the spring curve and the moment) and SHALL have a story for every shared UI primitive and pattern, in light and dark. Every value a foundation shows SHALL be read from the stylesheet the app uses, never written out by hand. Every component story SHALL name its component, so its page lists the component's props. It SHALL offer a switch over the shipped interface languages (OpenSpec `localization`). The workbench SHALL be a development tool only and SHALL add nothing to the shipped app or server.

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

#### Scenario: A type token changes
- **WHEN** a change sets `--text-h1` to a new size in the stylesheet
- **THEN** the Type foundation shows the new size and line height without an edit to the story

#### Scenario: A component page lists its props
- **WHEN** a contributor opens the docs page of any story under UI
- **THEN** it shows the props table of the component the story is about

### Requirement: Token lint covers the screens
The token lint SHALL cover the app, page and phone folders as well as the shared UI folder, with no allow-list of files. Raw palette colours, hex literals, literal colour functions (`rgb()`, `hsl()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()` with numeric values), raw and arbitrary text sizes, pixel font sizes, arbitrary line heights, raw and arbitrary radii, raw shadows, arbitrary stacking layers, arbitrary maximum widths, inline style colours and the legacy component classes SHALL each fail it. Outside the shared UI folder, the raw field class SHALL fail it: a screen uses the shared field components. A single marked line MAY opt out with a reason. A colour mixed from tokens (`color-mix()` over `var(--ot-…)`) passes.

#### Scenario: New raw size
- **WHEN** a change adds `text-xs` or `text-[9px]` to a screen
- **THEN** the token lint fails naming the file and line

#### Scenario: Allow-list only shrinks
- **WHEN** a change adds a file-level allow-list or a file to one
- **THEN** the lint's self-test fails; only a single marked line with a reason may opt out

#### Scenario: Phone screens are covered
- **WHEN** a change adds `z-[6]` to a component under the phone folder
- **THEN** the token lint fails naming the file and line

#### Scenario: Arbitrary reading width
- **WHEN** a change lays out a page with `max-w-[46rem]`
- **THEN** the token lint fails and names the measure tokens to use

#### Scenario: Raw field on a screen
- **WHEN** a screen renders `<input className="ui-input">`
- **THEN** the lint fails naming the file and line, and the same field written with the shared `Input` passes

#### Scenario: Literal colour function
- **WHEN** a change styles a screen with `rgb(148 163 184 / 0.35)`
- **THEN** the token lint fails naming the file, the line and the value

## ADDED Requirements

### Requirement: Workbench navigation order
Every workbench story and page SHALL sit under one of the sections Introduction, Guide, Proposals, Foundations, UI, Screens, Settings or Phone, shown in that order, and every title segment SHALL be in sentence case. A story whose title starts with any other section SHALL fail the workbench test.

#### Scenario: A stray section
- **WHEN** a change adds a story titled `Task/Reminders`
- **THEN** the workbench test fails naming the file and the allowed sections, and `Screens/Task/Reminders` passes

#### Scenario: Title case
- **WHEN** a story is titled `UI/ActionMenu`
- **THEN** the workbench test fails and `UI/Action menu` passes

### Requirement: Animations in script follow the motion tokens
An animation started from script SHALL take its duration from the motion tokens and SHALL NOT last longer than the 400 ms moment, the same ceiling the stylesheet obeys. A literal duration in a script animation SHALL fail the motion test.

#### Scenario: Reused item flash
- **WHEN** the user reopens an item from the list and it flashes
- **THEN** the flash fades within 400 ms, and under reduced motion it does not flash

#### Scenario: Literal duration
- **WHEN** a change calls `element.animate(frames, { duration: 1200 })`
- **THEN** the motion test fails naming the file and line

### Requirement: Reading widths are tokens
A page or panel that limits the length of its lines SHALL use a measure token: narrow (42 rem: forms, dialogs, a note column), reading (48 rem: a stream of cards, a settings page, the assistant), wide (60 rem: a board of tiles, a wide settings page) or text (72 characters: a run of prose), or a step of the named width scale. A small mark (a tick box, a chart bar, a heat cell) SHALL take the box or mark radius token. The notes editor's headings SHALL use the type scale's heading tokens.

#### Scenario: Settings and routines line up
- **WHEN** a settings page and the routine editor are shown side by side at 1280 px
- **THEN** both limit their content to the reading measure

#### Scenario: Note headings
- **WHEN** a note contains a level-one, level-two and level-three heading
- **THEN** each renders at a size and line height of the type scale, with no size outside it

### Requirement: One shared component per control
A screen SHALL use the shared component for each of these jobs and SHALL NOT rebuild it: a choice among two to four options that switches a view in place (segmented control), a text field, select or text area, a warning or information box (notice), an inline error message, an empty view, a text-styled action (the link button), an object's action menu, and a modal dialog. Every segmented control SHALL show its selected option the same way and SHALL move by arrow keys.

#### Scenario: Segmented controls look alike
- **WHEN** the Appearance settings, the theme row, a view's display choice and the palette bar are shown in light and dark
- **THEN** each selected option has the same fill and shadow, and Left and Right move the selection in each

#### Scenario: Errors look alike
- **WHEN** unlocking fails and renaming a label fails
- **THEN** both show the error in the shared error style, announced with their field

#### Scenario: Text links look alike
- **WHEN** the update banner, the import screen and an empty state each offer a text action
- **THEN** all three use the same colour, weight, underline on hover and focus ring

#### Scenario: Task page dialog
- **WHEN** the task page opens as a dialog and the user presses Escape
- **THEN** it closes with the shared dialog's exit motion and focus returns to the row that opened it

### Requirement: Shared primitives speak one vocabulary
The shared primitives SHALL name the same idea the same way: a semantic tone is one of `success`, `warning`, `danger` or `info` (a status dot adds `busy` and `off`); a destructive item or confirmation is marked by a boolean `danger`; a list of options is `{ value, label }`; dismissing is `onClose`; a reference to the element is the `ref` prop; a badge's soft or solid look is `look`. A primitive SHALL NOT show its text through the native `title` attribute.

#### Scenario: Status tones
- **WHEN** a setting row shows a working backup and a missing mail configuration
- **THEN** their status dots use the `success` and `warning` tones, drawn as before

#### Scenario: Destructive confirmation
- **WHEN** a screen asks to confirm deleting a project
- **THEN** the confirmation is marked `danger` and its confirm button is the danger button

### Requirement: Settings lead lines and row descriptions
The ban on taglines and helper lines SHALL NOT apply to a settings page's lead line (one sentence saying what the page is for) or to a setting row's description, when the text comes from the settings copy table and is at most 90 characters in English. A line that explains how to use the layout, a footnote or a hint remains banned everywhere.

#### Scenario: A settings page
- **WHEN** the user opens Settings → Notifications
- **THEN** the page shows its lead line from the copy table, each row its description, and no other explanatory line
