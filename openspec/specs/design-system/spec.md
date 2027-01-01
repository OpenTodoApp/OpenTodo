# design-system Specification

## Purpose

Defines OpenTodo's visual language, its design tokens and the guarantees that come with them. It also defines the contributor workbench that verifies every UI building block, so every screen looks consistent, stays accessible in both themes and keeps the app's emerald and slate identity.

## Requirements

### Requirement: Semantic design tokens
The web app SHALL define named tokens for surfaces, text, borders (a container edge, a softer divider and a control edge), the accent, priorities p1–p4, status (success, warning, danger, info), a 12-hue palette with solid and soft steps, type sizes, spacing, radii, elevations and motion durations and curves. Each colour token SHALL have a light and a dark value. Every colour token SHALL be authored in the OKLCH colour space, either as a literal `oklch()` value inside the sRGB gamut or as a mix of other tokens in OKLCH; a hex, `rgb()`, `hsl()` or named colour inside a token block SHALL fail the token lint. Every screen, shared component and component style class SHALL style colour through these tokens instead of raw colour literals, raw palette classes or fixed white and black.

#### Scenario: Theme switch
- **WHEN** the system colour scheme changes from light to dark
- **THEN** every surface, text, border, accent, priority, status and palette token switches to its dark value without a reload

#### Scenario: New component uses a raw colour
- **WHEN** a component added under the shared UI folder uses a raw Tailwind colour class or hex literal instead of a token
- **THEN** the token lint in `make check` fails and names the file and line

#### Scenario: A screen uses a raw colour
- **WHEN** a contributor adds `text-slate-500`, `bg-white` or a hex literal to a screen or to a component style class
- **THEN** the token lint in `make check` fails and names the file and line

#### Scenario: Screens awaiting their redesign
- **WHEN** a screen is on the lint's named allow-list because an open change is rewriting it
- **THEN** the lint skips only that screen, and adding a new entry to the allow-list fails the lint

#### Scenario: Stored data colour
- **WHEN** a screen passes a stored project, label or view colour to a component as data
- **THEN** the lint does not report it, and the colour renders through the palette

#### Scenario: A hex value in a token block
- **WHEN** a contributor writes `--ot-muted: #526075;` in the light token block
- **THEN** the token lint in `make check` fails and names the stylesheet line, and the same value written as `oklch(0.47 0.028 262)` passes

#### Scenario: Divider and container edges
- **WHEN** a list separates two groups with a hairline and a card draws its edge
- **THEN** the hairline uses the softer divider token and the card edge the container border token, and both stay visible (at least 1.1:1) on every surface in both themes

### Requirement: OpenTodo identity is preserved
On the OpenTodo themes (OpenTodo Light and OpenTodo Dark, the defaults), emerald SHALL be the default accent, and the accent SHALL come from the fixed set of accent themes the user can choose or the custom accent. Neutrals SHALL remain one slate family in every accent theme, with low chroma so they read calm rather than blue. The light theme SHALL keep white cards on a near-white canvas, and the dark theme SHALL keep a near-black slate canvas that is lifted off pure black so that canvas, surface and raised surface are told apart by lightness alone. Primary actions, the focus ring and the current navigation item SHALL use the accent of the current theme. Another theme (`themes`) MAY replace these colours with its own, and SHALL still keep canvas, surface and raised surface told apart by lightness.

#### Scenario: Primary button colour
- **WHEN** a primary button renders in the light theme with the default theme
- **THEN** its background is the emerald accent token and its label uses the on-accent text token

#### Scenario: Focus ring
- **WHEN** any interactive control receives keyboard focus
- **THEN** a visible focus ring in the accent colour appears, at least 2 px wide and offset from the control

#### Scenario: Another theme keeps the neutrals
- **WHEN** the theme is `indigo`
- **THEN** primary buttons, the focus ring and the current navigation item are indigo, while cards, canvas, text and borders use the same slate values as with emerald

#### Scenario: Dark surfaces separate by lightness
- **WHEN** a card sits on the dark canvas and a popover opens over the card
- **THEN** canvas, card and popover are three distinct lightness steps of the same hue, each at least 0.04 apart in OKLCH lightness, and the card is still readable with its border removed

#### Scenario: A palette keeps the surface steps
- **WHEN** a dark palette theme is active and a popover opens over a card on the canvas
- **THEN** canvas, card and popover are distinct lightness steps at least 0.04 apart, in the palette's own hue

### Requirement: Accessible contrast in both themes
Every text token SHALL reach a WCAG 2.2 contrast of at least 4.5:1 against every surface token it is allowed on, in both themes, for every accent theme and for every theme document shipped with the app. Non-text UI tokens (borders of inputs, focus ring, priority and palette solid steps) SHALL reach at least 3:1 against the surfaces they sit on. Text placed on a palette soft step SHALL reach 4.5:1. The contrast check SHALL measure the value the browser renders: a token written as an OKLCH literal or as a mix SHALL be resolved, and a translucent token SHALL be composited over the surface of the pair before the ratio is taken. Derived accent and palette steps SHALL be measured for every accent and every hue, not only the declared values, and a theme's derived tokens SHALL be measured as the device derives them.

#### Scenario: A token change breaks contrast
- **WHEN** a contributor changes the muted text token so that it falls to 4.2:1 on the canvas in dark mode
- **THEN** the contrast check in `make check` fails and names the token pair, theme and measured ratio

#### Scenario: Label chip readability
- **WHEN** a label chip renders with any palette hue's soft background and that hue's text step
- **THEN** the text contrast is at least 4.5:1 in light and in dark

#### Scenario: A new accent theme fails contrast
- **WHEN** a contributor adds or changes an accent theme so that its on-accent label reaches only 3.9:1 on the accent in light mode
- **THEN** the contrast check in `make check` fails and names the accent theme, mode, token pair and measured ratio

#### Scenario: A derived step is measured
- **WHEN** an accent's soft text step is derived by a mix and that mix yields 4.1:1 on the accent's soft surface in dark mode
- **THEN** the contrast check fails naming the accent, the mode, the pair and the measured ratio, even though no value was written by hand

#### Scenario: A translucent border is measured over its surface
- **WHEN** the dark divider token is a translucent white
- **THEN** the check composites it over each surface it is allowed on and measures the result, and a divider that vanishes on the raised surface fails naming that surface

#### Scenario: A shipped theme's derived token is measured
- **WHEN** a shipped theme sets only seeds and its derived label chip text reaches 4.3:1
- **THEN** the contrast check fails naming the theme, the pair and the ratio

### Requirement: Stored colours render through the palette
Project, label and view colours already stored as hex strings SHALL render using the palette hue nearest to the stored value, for both its solid and soft steps, on every screen that shows them. Rendering SHALL never write an op or change the stored value. A colour picked in the UI SHALL store the chosen hue's canonical solid hex.

#### Scenario: Legacy label colour
- **WHEN** a label stored with colour `#22c55e` is shown as a chip
- **THEN** it renders with the green palette hue's soft background and text step, and its stored colour is still `#22c55e`

#### Scenario: Offline and other devices
- **WHEN** a device without network renders the same label, and another device that has not updated yet renders it too
- **THEN** both show the label without any sync traffic. The updated device uses the palette steps and the older device shows the raw stored hex, with no conflict and no op written.

#### Scenario: Project colour in the calendar and the feed
- **WHEN** a task of a project stored with colour `#3b82f6` appears in the calendar grid and in the activity feed
- **THEN** both show the blue palette hue's solid step for that project, in light and in dark

### Requirement: Bundled typeface without network access
The web app SHALL ship its interface typeface inside the application and SHALL never request fonts from a third-party host. The font SHALL be available offline after the first load. If it fails to load, text SHALL render in the system sans-serif stack, with no invisible text. The bundled font SHALL keep its optical-size axis so that text at the display size uses the typeface's display cut, as long as the font file stays within 120 KB; above that the display cut SHALL ship as a second static instance for the display step only, declared under the same family name.

#### Scenario: First load
- **WHEN** a user opens the app on a fresh browser
- **THEN** the typeface is fetched from the OpenTodo server's own origin and no request goes to any other host

#### Scenario: Offline after install
- **WHEN** the installed app is opened with no network
- **THEN** text renders in the bundled typeface

#### Scenario: Font file missing
- **WHEN** the font file cannot be loaded
- **THEN** text is shown immediately in the system sans-serif font

#### Scenario: Display text uses the display cut
- **WHEN** a page title renders at the display size
- **THEN** the typeface's optical size follows the rendered size automatically, and body text keeps the text cut

### Requirement: Comfortable reading scale
List, control and navigation text rendered by shared UI components and screens SHALL be one token, the list step, 13 px at the default browser size; switching it to 14 px SHALL be a one-line change of that token. Secondary metadata SHALL be 12.5 px. Running text people read rather than scan (notes, comments being written, help articles, the day page's briefing) SHALL use the prose step, 15 px. Text smaller than 12 px SHALL be reserved for keyboard hints inside key badges, section labels and counts, all at the hint step (11.5 px, weight 500). The scale SHALL offer a 14 px header title, a 22 px page title for a task and a settings page, and one display step (28 px) for day page titles and large clocks, with tighter letter-spacing than body text; headings SHALL be weight 600, the display step weight 650, and the two largest steps SHALL carry negative letter-spacing. All text SHALL scale with the browser's font-size setting.

#### Scenario: Browser zoom setting
- **WHEN** the user sets the browser default font size to 20 px
- **THEN** list, prose and metadata text grow proportionally and no layout scrolls horizontally at 360 px wide

#### Scenario: No pixel sizes in screens
- **WHEN** a change uses an 11 px font size in a row chip
- **THEN** the token lint fails naming the file and line

#### Scenario: Display step
- **WHEN** a screen renders a title with the display type utility
- **THEN** it is 28 px at the default browser size, weight 650, with negative letter-spacing, and grows with the browser's font-size setting

#### Scenario: Clocks derive from the display step
- **WHEN** the Focus timer and a display route render their clocks
- **THEN** their size is a multiple of the display or prose step and is the same size as before this change within one pixel

#### Scenario: List text in one token
- **WHEN** the list step token is changed from 13 to 14 px
- **THEN** task rows, the sidebar, buttons and inputs all render at 14 px and nothing else in the stylesheet needs to change

### Requirement: Reduced motion
Interface transitions SHALL use one of three durations: 120 ms for interface feedback, 250 ms for emphasis, and one 400 ms *moment* reserved for the completion sequence, list reflow and overlay entrances; nothing SHALL last longer than 400 ms and no exit SHALL last longer than its entrance. Movement SHALL use an ease-out curve without overshoot (`--ease-spring`) or the calm ease; nothing SHALL bounce. When the system requests reduced motion, the app SHALL replace every movement, scale and height animation with an instant change or an opacity or colour fade of at most 120 ms, and SHALL skip view transitions. Under the no-motion attribute every transition and animation SHALL be instant, colour and opacity included.

#### Scenario: Completing a task with reduced motion
- **WHEN** reduced motion is requested and the user completes a task
- **THEN** the check mark changes state without a scale animation, the row's opacity fades within 120 ms and the rows below take their new places at once

#### Scenario: Nothing longer than a moment
- **WHEN** any sequence in the app is measured
- **THEN** no transition or animation is declared longer than 400 ms and every exit is shorter than or equal to its entrance

#### Scenario: Moment used for a hover
- **WHEN** a change applies the moment duration to a hover or a menu transition
- **THEN** the token lint fails naming the file and line

#### Scenario: Reduced motion skips view transitions
- **WHEN** reduced motion is requested and a reschedule moves three rows to another group
- **THEN** no view transition starts and the list shows its new order at once

### Requirement: Legacy component classes follow the tokens
The legacy button, input and keyboard-hint classes SHALL take their colours, radius and type from the tokens while any screen still uses them. Once no screen uses a legacy class, it SHALL be removed from the stylesheet and a test SHALL fail if it returns. Screens SHALL use the shared button, field and key-badge primitives instead.

#### Scenario: Unmigrated screen after the token change
- **WHEN** a screen still on the allow-list that uses the legacy button and input classes renders
- **THEN** its buttons and inputs use the token colours, radii and focus ring in both themes, and the automated layout check still passes

#### Scenario: Legacy class returns
- **WHEN** a change adds a `btn-primary` class to a screen after the classes were removed
- **THEN** the token lint fails naming the file and line

### Requirement: Design workbench
The repository SHALL include a design workbench that runs locally with one command. It SHALL show the foundations (colours with their resolved values and measured contrast, the tone scale, the border steps, the derived accent steps of every theme, the type scale including the display step, spacing, radii, elevation, and motion including the spring curve and the moment) and SHALL have a story for every shared UI primitive and pattern, in light and dark. It SHALL offer a switch over the shipped interface languages (OpenSpec `localization`). The workbench SHALL be a development tool only and SHALL add nothing to the shipped app or server.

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

### Requirement: Accessibility gate on stories
CI SHALL run an automated accessibility audit on every workbench story in light and dark. It SHALL fail on any serious or critical violation.

#### Scenario: Button without an accessible name
- **WHEN** a story renders an icon-only button without an accessible name
- **THEN** the UI check fails and names the story, theme and rule

### Requirement: Visual regression gate on stories
CI SHALL capture every workbench story in light and dark at 375 px and 1280 px wide and compare it with baselines. It SHALL fail when the difference exceeds a small threshold and report a diff image. Contributors SHALL be able to update baselines with one documented command. The baselines SHALL live outside main's history, on one branch that is replaced on every change; a pull request SHALL carry only the baselines it adds or changes, which the check lays over that set and which move to the branch once the pull request merges.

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

### Requirement: One icon set
Every pictogram in the client SHALL come from one line-icon set with a consistent grid and stroke. Emoji and Unicode symbols SHALL NOT be used as icons. User-written content and emoji typed by users are unaffected. Icons SHALL follow the current text colour, so they adapt to light and dark themes.

#### Scenario: Sidebar views use icons
- **WHEN** the sidebar renders Inbox, Today, Upcoming and the other built-in views
- **THEN** each entry shows an icon from the set and no emoji

#### Scenario: Theme follows text colour
- **WHEN** the user switches the system theme between light and dark
- **THEN** every icon changes colour with its surrounding text, without a separate dark asset

### Requirement: Icons are accessible
Decorative icons SHALL be hidden from assistive technology. A control whose only visible content is an icon SHALL have an accessible name that describes its action, and SHALL show that name as a tooltip on hover or focus with a fine pointer.

#### Scenario: Icon-only button announces its action
- **WHEN** a screen reader user focuses the menu button showing the "more" icon on a label row
- **THEN** it is announced with a name such as "Label actions", not as an unlabelled button or a symbol

### Requirement: Buttons
The client SHALL offer buttons in four emphasis levels (primary, secondary, ghost, danger), in three sizes, and as icon-only buttons. Every button SHALL show visible hover, focus-visible, pressed and disabled states; a disabled primary button SHALL lose the accent fill (a neutral fill with muted text), so it reads as disabled in the light and the dark theme alike. A button performing a pending action SHALL show a busy state, announce it, and ignore repeated activation until the action settles.

#### Scenario: Busy button ignores double activation
- **WHEN** a user presses "Save" twice quickly while the save is in progress
- **THEN** the action runs once, and the button shows a busy indicator with `aria-busy` until it finishes

#### Scenario: Focus is visible
- **WHEN** a keyboard user tabs onto any button
- **THEN** a focus ring in the accent colour is visible, with at least 3:1 contrast against the surface

#### Scenario: Disabled primary in the dark theme
- **WHEN** the Share dialog's email field is empty in the dark theme
- **THEN** its Share button has a neutral fill and muted text, not the accent, as it has in the light theme

### Requirement: Form controls
Text inputs, text areas, selects, number inputs, checkboxes, radio groups and switches SHALL share one visual style, each with a visible label, an optional description, and an error state. The description and error are announced with the field. A binary setting that takes effect immediately SHALL be presented as a switch with switch semantics; a choice that is submitted with a form SHALL be a checkbox; one choice among two to six options that each need a word of explanation SHALL be a radio group. The switch SHALL be a 32 × 18 px track with the accent when on, with a hit area of at least 44 px on touch screens. A select SHALL draw its own chevron in the muted text colour instead of the platform's arrow. Screens SHALL NOT use a raw radio input or a number field without the shared style.

#### Scenario: Error is announced
- **WHEN** a field fails validation
- **THEN** it shows the error text below the field in the danger colour, is marked invalid, and assistive technology reads the error together with the label

#### Scenario: Immediate setting is a switch
- **WHEN** a screen reader user focuses a preference that applies immediately
- **THEN** it is announced as a switch with its on or off state

#### Scenario: Compact switch and select
- **WHEN** the form-controls story is shown at 1280 px in light and in dark
- **THEN** the switch is 32 × 18 px, the select shows the drawn chevron at its right in the muted colour, and the accessibility gate passes

#### Scenario: No raw radios
- **WHEN** a screen under `web/src/app` renders `<input type="radio">` directly
- **THEN** the UI lint fails naming the file and line

### Requirement: Menus are keyboard navigable
Action menus SHALL expose menu semantics. When a keyboard user opens a menu, focus SHALL move to its first enabled item; a tap-opened menu may rest focus on the overlay itself. Unmodified Up and Down SHALL move between items, Home and End SHALL jump to the first and last item, and Enter or Space SHALL activate the focused item. Escape SHALL close the topmost menu or return from its current step. A shortcut shown on an enabled item SHALL activate that item in the open menu, even with focus on another item or on the overlay itself, except for the ordinary navigation and focused-item activation keys. Shortcut matching SHALL support the advertised chords, alternatives and sequences, the existing keyboard layout rules, and the device's Single-key shortcuts setting. A matching shortcut SHALL take precedence over type-ahead. An unmatched letter SHALL move focus to the next item starting with it. An incomplete sequence SHALL expire after the same interval as the other shortcut sequences. Ordinary navigation and focused-item activation SHALL cancel a pending sequence and keep their usual behavior. A wrong continuation otherwise SHALL cancel it without activating another item. The menu SHALL use only its current visible enabled items, ignore composition and keys in text fields, and never run a shortcut behind the overlay. Selecting by shortcut SHALL run the same action as clicking, including its confirmation, picker, menu closing or staying open, and focus restoration. Data changes SHALL work offline and converge exactly as selecting by pointer, through the existing operations.

#### Scenario: Arrow keys move through items
- **WHEN** a keyboard user opens a view's "more" menu and presses Down twice, then Enter
- **THEN** the third enabled item runs and focus returns to the menu button

#### Scenario: Type-ahead
- **WHEN** a menu is open and the user types "d" and no enabled item's shortcut starts with that key
- **THEN** focus moves to the next item whose label starts with "d", such as "Delete view"

#### Scenario: Advertised chord
- **WHEN** a habit menu opens with Check in focused and the user presses Shift+Space
- **THEN** the habit logs the tiny version with the same Undo as selecting that item and the menu closes

#### Scenario: Keyboard after touch
- **WHEN** a person taps a menu open and then presses a displayed shortcut on their attached keyboard while focus rests on the overlay
- **THEN** the same enabled menu item activates without first moving keyboard focus to it

#### Scenario: Modified arrow
- **WHEN** a row's action menu offers Move up with Alt+Up and the user presses it
- **THEN** the row moves as if the item was clicked

#### Scenario: Sequence wins over a single key
- **WHEN** the account menu offers Help with `g` then `?` and Keyboard shortcuts with `?`, and the user presses `g` then `?`
- **THEN** Help opens

#### Scenario: Single-key shortcut preference
- **WHEN** the Single-key shortcuts preference is off and an open menu advertises `c` for Complete and F2 for Edit
- **THEN** `c` performs only type-ahead, while F2 still activates Edit

#### Scenario: Disabled item and confirmation
- **WHEN** a menu offers Delete as a disabled item, the user presses its shortcut, and later opens a menu with an enabled Delete action requiring confirmation and presses that shortcut
- **THEN** the disabled item has no effect and the enabled item opens its usual confirmation without performing the deletion

#### Scenario: Focused activation
- **WHEN** a user moves focus to an item in a menu and presses Enter or Space
- **THEN** that item activates, regardless of any other item's row shortcut hint

### Requirement: Menu item anatomy
Each menu item SHALL show a label and MAY show a leading icon and a trailing keyboard shortcut hint. Related items SHALL be grouped and visually separated. Destructive items SHALL use the danger colour and be placed last. Unavailable items SHALL be shown disabled with the reason available as a description, rather than hidden, when their absence would confuse.

#### Scenario: Destructive item is distinct
- **WHEN** a user opens a label's menu
- **THEN** "Delete label" appears last, separated from the other items, in the danger colour

#### Scenario: Shortcut hint
- **WHEN** a menu item has a keyboard shortcut
- **THEN** the shortcut is shown right-aligned in the item, and is also included in its accessible description

### Requirement: Smart picker
Choosing one or more items from a collection (people, labels, projects, tasks) SHALL use a picker that combines a text field with a list of options and follows the ARIA combobox pattern. Focus stays in the field while arrow keys move the active option. Enter picks, Escape closes, and the number of results is announced as it changes.

#### Scenario: Keyboard picking
- **WHEN** a user opens a picker, types "wo", presses Down, then Enter
- **THEN** the second matching option is picked and the picker closes or clears, depending on whether it allows multiple picks

#### Scenario: Results are announced
- **WHEN** typing narrows the list to three options
- **THEN** assistive technology announces that three results are available

### Requirement: Picker ranking
With an empty query, a picker SHALL list the most probable options first: the options picked most recently in that picker context on this device, then the most frequently picked, then the rest in the source's natural order. The current selection SHALL be marked. Pick history SHALL stay on the device: it is not synced, exported or sent to the server, and it is cleared on sign-out.

#### Scenario: Recent pick comes first
- **WHEN** a user assigned the label "errands" a moment ago and then opens the label picker on another task
- **THEN** "errands" appears at the top of the list before alphabetical labels

#### Scenario: Works offline
- **WHEN** the device is offline and the user opens any picker
- **THEN** the ranking is computed from local data only and the picker works as online

#### Scenario: History is not shared
- **WHEN** the same user opens the label picker on a second device
- **THEN** the order reflects only the picks made on that second device

### Requirement: Picker matching
Typing SHALL filter options case- and accent-insensitively. An option matches when every typed word is a prefix of a word in its label or secondary text, or when the typed letters appear in order in the label (fuzzy). Prefix matches SHALL rank above fuzzy matches, and the matching characters SHALL be highlighted.

#### Scenario: Word prefix
- **WHEN** the user types "gro sh" in a project picker
- **THEN** "Grocery shopping" is listed above any fuzzy-only match

#### Scenario: Accent-insensitive
- **WHEN** the user types "cafe"
- **THEN** a label named "Café" matches

### Requirement: Grouped, hierarchical and creatable pickers
A picker SHALL support named groups of options and indented hierarchy, such as a project tree that shows each match's parent path. When the source allows creation and no option equals the query, the picker SHALL offer a "Create “query”" option, placed last.

#### Scenario: Nested project match shows its path
- **WHEN** the user types "q3" and a sub-project "Q3 plan" lives under "Work"
- **THEN** the option reads "Q3 plan" with "Work" shown as its path

#### Scenario: Create row
- **WHEN** the user types "urgent" in the label picker and no label has that name
- **THEN** the last option is "Create “urgent”", and picking it creates the label and assigns it

### Requirement: Large and asynchronous sources
A picker SHALL handle collections of at least 10,000 options without visible input lag, rendering only the visible rows. A source that loads results asynchronously SHALL show a loading state, ignore results that arrive for an outdated query, and show an empty state with guidance when nothing matches.

#### Scenario: Stale results ignored
- **WHEN** the user types "ab" then quickly "abc", and the results for "ab" arrive after those for "abc"
- **THEN** the list shows only the results for "abc"

#### Scenario: Empty state
- **WHEN** no option matches the query and creation is not allowed
- **THEN** the list shows a "No matches" message instead of an empty box

### Requirement: Picker presentation
A picker SHALL open inline, anchored to its field, from 640 px wide, and as a bottom sheet with its field at the top below 640 px, following the overlay rules for viewport fit, Escape and focus return.

#### Scenario: Phone sheet
- **WHEN** a user on a 375 px wide phone opens the assignee picker
- **THEN** it opens as a bottom sheet with the search field focused and the on-screen keyboard not covering the options

### Requirement: Surfaces and data display
The client SHALL offer shared cards, badges or chips (solid and soft variants in the palette colours), avatars, tabs, timelines and empty states. An avatar without a picture SHALL show the person's initials on a palette colour derived deterministically from their account id, so the same person always has the same colour on every device. Tabs SHALL use roving focus, with arrow keys moving between tabs.

#### Scenario: Same colour everywhere
- **WHEN** a member appears in the assignee chip, a comment and the members list, on two devices
- **THEN** their avatar has the same initials and colour in every place

#### Scenario: Tabs by keyboard
- **WHEN** a keyboard user focuses a tab list and presses Right
- **THEN** focus and selection move to the next tab and its panel is shown

### Requirement: Settings section and row patterns
Settings content SHALL be built from sections and rows with a fixed anatomy. A section is a flat titled group with a one-line description and rows divided by hairlines; it has no help link of its own in its header and no action in its header. Its heading SHALL outrank its rows: at least the size and weight of a row label, in the strong text colour. A section MAY be shown without its heading when it is the only section of its page, its line then serving as the page's lead line. The description SHALL be one sentence of at most 90 characters in English and MAY end with an inline "Learn more" link that opens contextual help at the section's screen id; an option in a choice section SHALL have a label and at most 60 characters of description; anything longer belongs in Help. A row puts a label and its description beside the control from 640 px wide, stacks them below 640 px except when its only control is a switch, which stays at the end of the label's line, shows the current state as a status dot with its word beside the label before any action, and places a primary action as the control of its last row. Keyboard hints live in tooltips, never as paragraphs.

#### Scenario: Row stacks on phones
- **WHEN** a settings row with a select is shown 375 px wide
- **THEN** the label and description sit above the control, and nothing scrolls horizontally

#### Scenario: Switch row on phones
- **WHEN** a settings row with a switch is shown 375 px wide
- **THEN** the switch is at the end of the label's line, the description wraps below the label, and nothing scrolls horizontally

#### Scenario: Two-factor section anatomy
- **WHEN** a user with two-factor off opens Account
- **THEN** the Two-factor row shows a warning status dot with "Off" beside its label and "Set up" as its control, and the section header has no button or help link

#### Scenario: Heading outranks rows
- **WHEN** the settings-section story is shown at 1280 px in light and in dark
- **THEN** the section heading is at least as large and as heavy as the row labels, is drawn in the strong text colour, and the accessibility gate passes

#### Scenario: Learn more is part of the line
- **WHEN** the settings-section story is shown at 1280 px with a description and a Learn more link
- **THEN** the link sits at the end of the description line in the metadata size, is reachable with Tab after the heading and before the first control, is announced as "Learn more: <section title>", and the section header has no button

#### Scenario: Literal description in a story
- **WHEN** a story passes a literal 120-character sentence as a settings section's description instead of a copy-table entry
- **THEN** the settings copy lint in `npm test` fails naming the story file and line

### Requirement: Confirmation dialog
The client SHALL offer one shared confirmation dialog, used instead of the browser's native confirm prompt. It SHALL name the action and its consequence, start focus on the safe choice, cancel on Escape and return focus to the control that opened it. A destructive confirmation SHALL NOT close on an outside tap. The client SHALL NOT use the browser's native `confirm()`, `prompt()` or `alert()` anywhere: confirmations use this dialog, and a question that needs an answer (such as the address of a link in a note) uses a small dialog of the app that validates the answer before it is applied.

#### Scenario: Destructive confirmation by keyboard
- **WHEN** a keyboard user triggers a destructive action and the confirmation dialog opens
- **THEN** focus is on Cancel, Escape closes the dialog without acting, and focus returns to the control that opened it

#### Scenario: Outside tap does not confirm or dismiss
- **WHEN** a destructive confirmation is open and the user taps outside it
- **THEN** the dialog stays open and nothing is changed

#### Scenario: Leaving a shared project
- **WHEN** a member chooses Leave in the share dialog
- **THEN** the app's confirmation dialog names the project, and the member leaves only after confirming

#### Scenario: Link address in a note
- **WHEN** a user selects text in a note, presses Mod-k and enters `javascript:alert(1)`
- **THEN** the link dialog says the address must start with `https://`, `http://` or `mailto:` and keeps the text unlinked; a valid address links the selection, which syncs like any note edit (offline it is saved locally and uploaded later)

### Requirement: List row
The client SHALL offer one shared list row with an optional leading icon or avatar, a primary label, secondary details, optional badges and an optional trailing menu, reachable and operable by keyboard.

#### Scenario: List row on a phone
- **WHEN** a list row with a long label, several badges and a trailing menu is shown 320 px wide
- **THEN** the label wraps or truncates, the menu stays reachable, and nothing scrolls horizontally

### Requirement: Primitive quality bar
Every shared building block SHALL be documented in the component workbench, with stories covering its states in light and dark themes at phone and desktop widths. It SHALL pass automated accessibility checks with no violations, and SHALL have a visual-regression baseline and unit tests for its behaviour. A building block that misses any of these SHALL NOT be used by screens.

#### Scenario: Missing story fails CI
- **WHEN** a new primitive is added under the shared UI folder without a stories file
- **THEN** the design-system check in CI fails and names the primitive

#### Scenario: Accessibility regression fails CI
- **WHEN** a change removes the accessible name from an icon-only button story
- **THEN** the accessibility gate fails on that story

### Requirement: Accent marks interaction
Screens SHALL use the accent tokens for actions, selection, links, focus and the current navigation item, and SHALL NOT use them for completion or status.

#### Scenario: Completed task and primary action
- **WHEN** a completed task's check mark and a primary button are shown on the same screen
- **THEN** the check mark uses the success token and the button uses the accent token, even though both are emerald today

### Requirement: Status and priority colours follow meaning
Screens SHALL use success for completion and positive confirmation, danger for errors and destructive actions, warning for cautions, info for neutral notices, and p1 to p4 for task priority, choosing each by what it means rather than by its current hue.

#### Scenario: Error message
- **WHEN** a form shows a validation error
- **THEN** the message uses the danger text token in light and in dark

### Requirement: Migration keeps the look
While the accent is emerald, moving a screen onto tokens SHALL keep its light and dark look, apart from shade differences to the nearest token: layout, borders, states and emphasis SHALL stay the same.

#### Scenario: No visible regression
- **WHEN** a screen is compared before and after the migration in light and in dark
- **THEN** layout, borders, states and emphasis are unchanged, and any difference is limited to a shade moving to its token value

### Requirement: Page template primitives
The client SHALL offer a page header primitive (title in the page title size, optional meta, up to two actions, an overflow menu, a Help action) and a page body primitive with the three content widths named in `app-shell`. Every view SHALL use them; an automated check SHALL fail when a view under the app folder renders a level-one heading outside the page header primitive.

#### Scenario: Heading outside the template
- **WHEN** a change adds a view with its own `h1`
- **THEN** the design-system check fails naming the file

### Requirement: Tooltip primitive
The client SHALL offer one tooltip that opens on hover after 400 ms and on keyboard focus at once, shows a label and an optional shortcut, closes on Escape and blur, is announced as the control's description, and does not open on touch on a control (the accessible name still applies). On a device whose primary pointer is coarse, a tooltip on an element that is not a control and is not inside one (a word, a time, a badge) SHALL open at once on a tap of that element, since the tap would otherwise do nothing and the text can be read no other way there; it SHALL close on a second tap of the element, on a press anywhere else, on a scroll, on Escape and on blur. A control is a link, a button, a form field, or an element with the role of one. Focus SHALL open the tooltip only when the page's last input before it was a key press, or when there has been no press yet; focus that follows a press of a finger, a mouse or a pen SHALL NOT open it, whether it arrives while the press is held, after it is released, or later when a closing surface returns focus to the control. On a device whose primary pointer is coarse, a key press SHALL count only when an on-screen keyboard cannot make it (a key outside a text field, a chord with Ctrl, Alt or Meta, Tab or Escape). A control's accessible name SHALL NOT depend on its tooltip. Icon-only buttons SHALL use it by default, including a button that opens a menu. The native `title` attribute SHALL not be used in screens; a lint SHALL fail on it. This is presentation only: it reads and writes no data and behaves the same offline.

#### Scenario: Keyboard user sees the hint
- **WHEN** a keyboard user focuses the notifications button
- **THEN** a tooltip reading "Notifications" appears at once and leaves on blur

#### Scenario: Icon-only menu button
- **WHEN** a pointer rests on a list's Filter button or a page header's More actions button
- **THEN** after 400 ms a tooltip shows the button's name, while a menu button that shows its name as text gets no tooltip

#### Scenario: Native title in a screen
- **WHEN** a change adds `title=` to a button under the app folder
- **THEN** the lint fails naming the file and line

#### Scenario: Tap on a phone
- **WHEN** the user taps the sync status in the drawer on a 360 px touch screen, or holds a finger on it and lifts it
- **THEN** the button has focus and no tooltip appears, at once or later

#### Scenario: Tap a word that explains itself
- **WHEN** on a touch phone a person taps "(pending)" beside an entry of Updates, which is text with a tooltip and not a control
- **THEN** the tooltip "Not yet synced" appears at once, and a tap elsewhere or a scroll closes it

#### Scenario: A tooltip inside a button
- **WHEN** on a touch phone a person taps a badge with a tooltip that sits inside a button
- **THEN** the button does what it does and no tooltip appears

#### Scenario: Focus returned after a tap
- **WHEN** the user taps a button that opens a sheet and closes the sheet with a tap, so focus returns to the button
- **THEN** no tooltip appears

#### Scenario: Click, then Tab
- **WHEN** a mouse user clicks an icon button, then presses Tab and Shift+Tab
- **THEN** the click shows no tooltip and the focus that returns with Shift+Tab shows it at once

#### Scenario: Keyboard attached to a tablet
- **WHEN** the user of a touch tablet with a keyboard presses Tab until an icon button has focus
- **THEN** its tooltip appears at once

### Requirement: Skeleton primitive
The client SHALL offer a skeleton block in the row, line and card shapes, with a subtle shimmer that is still under reduced motion, used wherever local data is awaited.

#### Scenario: Reduced motion
- **WHEN** reduced motion is requested and a list is loading
- **THEN** the skeleton rows are static

### Requirement: Three surfaces
Screens SHALL use five surface styles only: row (row radius, no shadow, the hover token as its hover tint), card (card radius, no shadow, a border), overlay (popover radius, the popover surface, the strong edge, the third elevation), column (card radius, sunken fill, no shadow, no border in light, border in dark; for a board column, the Statistics dashboard and any other container of cards), and flat section (no fill, no radius, no shadow, separated from its neighbours by vertical space and one hairline; for the secondary sections of a settings page). Lists and cards SHALL be flat: only overlays carry a shadow. Each style SHALL be one component class in the stylesheet. Raw radius and shadow utilities SHALL not appear in screens; the token lint SHALL fail on them.

#### Scenario: Raw shadow in a screen
- **WHEN** a change uses a raw shadow utility in a screen
- **THEN** the token lint fails naming the file and line

#### Scenario: Column surface by its class
- **WHEN** a screen draws a container of cards with the column class
- **THEN** it has the sunken fill, the card radius and no shadow in light, a border in dark, and the token lint passes

#### Scenario: Hand-made flat section
- **WHEN** a screen separates two sections with a raw border utility instead of the flat section class
- **THEN** the token lint fails naming the file and line

#### Scenario: Overlay on the popover surface
- **WHEN** a menu, popover, tooltip or sheet opens over a list in dark mode
- **THEN** it is drawn on the popover surface with the strong edge and a shadow, while the cards and rows under it have no shadow

### Requirement: Token lint covers the screens
The token lint SHALL cover the app folder as well as the shared UI folder, with a per-file allow-list that may only shrink and reaches zero when this change is complete. Raw palette colours, hex literals, literal colour functions (`rgb()`, `hsl()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()` with numeric values), raw text sizes, pixel font sizes, raw radii, raw shadows and the legacy component classes SHALL each fail it. A colour mixed from tokens (`color-mix()` over `var(--ot-…)`) passes.

#### Scenario: New raw size
- **WHEN** a change adds `text-xs` to a screen that is not on the allow-list
- **THEN** the token lint fails naming the file and line

#### Scenario: Allow-list only shrinks
- **WHEN** a change adds a file to the allow-list
- **THEN** the lint's self-test fails

#### Scenario: Literal colour function
- **WHEN** a change styles a screen with `rgb(148 163 184 / 0.35)`
- **THEN** the token lint fails naming the file, the line and the value

### Requirement: Core screens in the workbench
The workbench SHALL have stories with fixture data for every core screen of the screen inventory (OpenSpec `web-app` "Interface audit tour"): at least the sidebar, the shell with a list and the panel open, the task row in every state, a task list with groups, the board, the Day, Week, Month and Plan calendars, the timeline, quick add with chips, the page header, the settings page, the Inbox triage, the Labels, Filter, Filters overview, Updates, Completed, Trash, Next, Waiting, Someday and Anytime views, the Ask screen, the task panel with each of its tabs, each in light and dark at 375 and 1280 px, under the same accessibility and visual-regression gates as the primitives. A script SHALL compare the inventory's core screens with the stories and SHALL fail naming every core screen without one; a screen SHALL be marked core in the inventory by its frequency of use (daily or weekly), not by whether a story exists. The stories of the calendars, the timeline, the settings page and the statistics SHALL show the surfaces: a Week with task blocks, an event block, a free event, an unestimated block, a dimmed past day and the now line; a Month with filled rows and a dimmed past week; a Plan row of columns with an event row, a projected row and an over-capacity header; a timeline with a bar across today and a past deadline; a settings page with its primary card and two flat sections; the statistics tiles with a positive, a negative and a "–" comparison above a flat panel.

#### Scenario: Row state missing
- **WHEN** a change adds a new chip to the task row without a story state showing it
- **THEN** the review checklist of the change names the missing state and the visual baseline does not cover it

#### Scenario: Shell baseline
- **WHEN** a change moves the panel by 8 px
- **THEN** the shell story's visual check fails with a diff image

#### Scenario: Core screen without a story
- **WHEN** a change adds a route that the inventory marks as used weekly and adds no story for it
- **THEN** the story-coverage check fails naming the route and the story title it expects

#### Scenario: Rare screen without a story
- **WHEN** the inventory marks the password reset screen as rarely used and it has no story
- **THEN** the story-coverage check reports it as uncovered without failing

#### Scenario: Event style regression
- **WHEN** a change gives event blocks a hue fill
- **THEN** the Week story's visual check fails with a diff image and the review names the "Filled blocks and bars" requirement

### Requirement: Interface budget
Every change that touches a screen SHALL state in its design how it stays within the interface budget: at most two rows of chrome above the first item of a list, at most seven properties with a value shown by default on an empty task, the task page's facts in at most four named groups of at most six rows (unset facts read as quiet actions, never as empty fields), at most six primary sidebar destinations, at most three vertical scroll regions per screen, and every new shortcut registered without conflict. The measurable limits SHALL be enforced by tests.

#### Scenario: A feature adds a banner
- **WHEN** a change renders a banner between the page header and the first task
- **THEN** the budget test fails naming the view

#### Scenario: The facts column grows
- **WHEN** a change adds a seventh row to one of the task page's fact groups
- **THEN** the budget test fails naming the group

### Requirement: Secondary text is one size
Secondary text in screens SHALL be the metadata size only. Every time, count, duration and other number shown in the interface SHALL use tabular figures in the interface face, never a monospace face, so that digits line up and do not shift as they change; prose in notes and comments keeps proportional figures. Two icon sizes SHALL be used in content (16 px in rows, 20 px in headers) and one in chips (12 px).

#### Scenario: Estimate chip
- **WHEN** a row shows "1 h 30"
- **THEN** it is set in the interface face at the metadata size with tabular figures

#### Scenario: Numbers do not shift
- **WHEN** the Focus clock counts from 10:00 to 09:59, and a sidebar count changes from 9 to 10
- **THEN** the digits keep their width and the text around them does not move

#### Scenario: Prose keeps proportional figures
- **WHEN** a comment contains "meet at 3 for 2 hours"
- **THEN** its digits render with proportional spacing like the rest of the sentence

### Requirement: One focus style
Every interactive control in screens SHALL show the token focus ring on keyboard focus and nothing else; a control SHALL not draw its own border or colour change for focus. An element without a ring of its own (a row's open button, a tab panel) SHALL draw the token ring too, never the browser's default outline; a field and a frame around a field (the composer) SHALL show the field's focus border and soft ring. A tab panel and a scroll region SHALL draw the ring inside their edge. What a tap focused SHALL show no ring. The accessibility gate SHALL include a focus-visibility check on the core-screen stories.

#### Scenario: Priority chip focus
- **WHEN** a keyboard user focuses a priority option
- **THEN** the token focus ring is shown and the option's border does not change

#### Scenario: A task row opened from the keyboard
- **WHEN** a keyboard user opens a task from the Inbox and focus returns to its row
- **THEN** the row shows the token focus ring, not a black or white browser outline

#### Scenario: The assistant's composer
- **WHEN** the assistant opens with its composer focused, in the light or the dark theme
- **THEN** the composer's frame shows the field's focus border and soft ring, not a thick near-black or white box

### Requirement: High-contrast and no-motion presentation
The tokens SHALL offer a high-contrast override (`data-contrast="high"` on the document root) in which surfaces are pure white or pure black, text reaches at least 7:1 on every surface it is allowed on, soft tints are replaced by outlines, and non-text UI reaches at least 3:1; and a no-motion attribute (`data-motion="none"`) that sets every transition and animation duration to zero. Both SHALL combine with any theme mode, accent and theme and SHALL be covered by the contrast check. Under the high-contrast override no theme's colours SHALL apply, whatever theme is chosen.

#### Scenario: Override in both modes
- **WHEN** the root carries `data-contrast="high"` in light mode and then in dark mode
- **THEN** the canvas is pure white with black text, then pure black with white text, and every allowed text and surface pair measures at least 7:1

#### Scenario: Override pair fails the check
- **WHEN** a contributor changes a high-contrast text token so a pair falls to 6:1
- **THEN** the contrast check in `make check` fails and names the pair, the override and the measured ratio

#### Scenario: No motion
- **WHEN** the root carries `data-motion="none"` and a task is completed
- **THEN** the row changes state with no transition or animation, as under the system's reduced-motion setting

#### Scenario: High contrast over a palette
- **WHEN** a palette theme is chosen and the root carries `data-contrast="high"`
- **THEN** every surface, text and accent token has the high-contrast value, the same as over OpenTodo's themes

### Requirement: Hooks lint gate
The web app's checks SHALL lint its source for the Rules of Hooks and for effect, memo and callback dependencies, and SHALL fail on any finding. A suppression of either rule SHALL state its reason, and a suppression that no longer suppresses anything SHALL fail the check. The gate is a development check only and adds nothing to the shipped app.

#### Scenario: Missing effect dependency fails the check
- **WHEN** a change adds an effect that reads a prop not listed in its dependencies
- **THEN** the hooks lint fails and names the file, the line and the missing dependency

#### Scenario: Stale suppression fails the check
- **WHEN** a dependency suppression remains on an effect whose dependencies are now complete
- **THEN** the hooks lint fails on the unused suppression

#### Scenario: Justified suppression passes
- **WHEN** a mount-only effect carries a dependency suppression followed by its reason
- **THEN** the hooks lint passes

### Requirement: Hermetic web tests
The web test suite SHALL NOT reach the network: a request a test did not mock SHALL fail that test and name the request. Interaction tests SHALL wait for the condition they assert, with a deadline, rather than for a fixed time, so that a busy machine running tests in parallel only makes them slower, never failing.

#### Scenario: Unmocked request
- **WHEN** a test renders a screen that asks the server for data and the test mocks no request
- **THEN** the test fails with a message naming the method and path of the request

#### Scenario: Busy machine
- **WHEN** the full web suite runs with more parallel workers than processor cores
- **THEN** every test passes as it does on an idle machine

### Requirement: The design system stands alone

The shared building blocks in `web/src/ui`, overlays (dialogs, menus, popovers, toasts) included, SHALL NOT depend on any screen in `web/src/app`, so every primitive can be built, tested and shown in the workbench without the screens. Screens SHALL import shared UI, overlays included, through the `web/src/ui` barrel. The lint run of `make check` SHALL fail when a file under `web/src/ui` imports from `web/src/app`. This is a code-structure rule: it changes nothing a user sees, works the same offline, and has no effect on sync.

#### Scenario: A primitive imports a screen module

- **WHEN** a file under `web/src/ui` imports anything from `web/src/app`
- **THEN** the lint run fails and names the import

#### Scenario: Primitives use overlays from the design system

- **WHEN** the Combobox, ConfirmDialog or PageHeader opens a popover, dialog or menu
- **THEN** it uses the overlay module in `web/src/ui/overlay` and behaves as before on every screen size

### Requirement: Component size limit
The web app's checks SHALL fail when a function in the app's source (a component, hook or helper; tests, stories and test kits excepted) is longer than 250 lines. A function that was already longer when the limit came in SHALL be listed by file with a ceiling and the reason it is long; a listed ceiling SHALL NOT be raised, and the entry SHALL be removed once the function fits the limit. Splitting a screen to meet the limit SHALL NOT change what it shows, what its keys do or what it writes.

#### Scenario: New long component fails the check
- **WHEN** a change adds a component whose function is longer than 250 lines
- **THEN** the web lint fails and names the file, the line and the function's length

#### Scenario: Allow-listed function grows
- **WHEN** a change makes an allow-listed function longer than its listed ceiling
- **THEN** the web lint fails for that function

#### Scenario: Split task list behaves as before
- **WHEN** the task list is split into hooks, pure grouping functions and bodies
- **THEN** its groups, keyboard shortcuts with their read-only checks, drag and drop, tree semantics for assistive technology and per-row re-rendering behave as before, as shown by the existing list tests

### Requirement: Recent picks in a project tree
A picker that shows a tree (projects with their sub-projects) SHALL keep the tree's shape. When the tree has at least 12 entries and the device has recent picks for that picker, it SHALL offer up to five of them first under a "Recent" heading and head the tree below "All". A shorter tree SHALL show each entry once, in tree order, with no "Recent" group.

#### Scenario: Short project list has no duplicates
- **WHEN** a user with four projects, three of them picked before as the import target, opens "Tasks without a project go to"
- **THEN** each project is listed once, in tree order, and there is no "Recent" heading

#### Scenario: Long project list offers recent picks
- **WHEN** a user with fifteen projects, one of them picked before, opens the same picker
- **THEN** that project is listed first under "Recent", and the full tree follows under "All"

### Requirement: Names are announced

Text that stands for a longer phrase (a count read as "3 comments", an icon read as "Has notes", a deadline read with its date, a warning read in place of a title) SHALL reach assistive technology as visually hidden text inside the element, with the abbreviated visible text hidden from it, and SHALL NOT be an `aria-label` or `aria-labelledby` on an element without a role. An element whose name describes a container SHALL have the role the name belongs to. The web lint SHALL refuse `aria-label` and `aria-labelledby` on a `span` or `div` without a role. The hidden text SHALL NOT change layout or widen a scroller. This is presentation only: no data is stored, and it behaves the same offline.

#### Scenario: A count chip

- **WHEN** a row shows a comment chip with "3"
- **THEN** a screen reader reads "3 comments" and the chip carries no `aria-label`

#### Scenario: An icon-only chip

- **WHEN** a task has notes
- **THEN** its row's notes chip is read as "Has notes"

#### Scenario: A name on a span

- **WHEN** a component puts `aria-label` on a `span` without a role
- **THEN** `npm run lint` fails and names the file and line

### Requirement: Icon catalogue
The icons a person can choose for their own things (projects and sections) SHALL come from one catalogue, a curated subset of the app's icon set of at least 300 icons. Each entry SHALL have a stable name (lowercase letters, digits and hyphens), one category, and search keywords. A name, once in a released catalogue, SHALL never be removed or given a different picture; a picture that changes meaning gets a new name. The catalogue SHALL be defined once in the repository; the server SHALL hold an identical list of names, and a test SHALL fail when the two differ.

The icons of the interface itself SHALL be available without loading the catalogue. The rest of the catalogue SHALL load only when a picker opens or when something stored names an icon outside the interface icons, and SHALL work offline once loaded. Until it has loaded, and for any name the device does not know (written by a newer client), the place of the icon SHALL show the fallback of what carries it (a project's colour dot, nothing before a section title), and SHALL never show an error, a broken image or an empty box.

The picker SHALL search as the person types, matching the name, the keywords and the category, with category names in the interface language. It SHALL list results grouped by category, offer "No icon" first, show the current choice as selected, and be fully usable from the keyboard (type to filter, arrows to move, Enter to pick, Esc to close without a change).

#### Scenario: Find an icon by a keyword
- **WHEN** the user opens the icon picker of a project and types "dog"
- **THEN** the results include the paw and dog icons under their category, and Enter on the first result sets it as the project's icon

#### Scenario: Category names in the interface language
- **WHEN** the interface is in Italian and the user types "cibo" in the picker
- **THEN** the icons of the Food category are listed

#### Scenario: Icon from a newer client
- **WHEN** a project carries an icon name that is not in this device's catalogue
- **THEN** the sidebar and the page header show the project's colour dot, and the stored name is kept unchanged

#### Scenario: Catalogue offline
- **WHEN** the catalogue has been loaded once and the device goes offline, then the user opens the icon picker
- **THEN** the picker lists and searches the whole catalogue without a network request

#### Scenario: Server list drifts from the catalogue
- **WHEN** a contributor adds an icon to the catalogue without regenerating the server's list
- **THEN** the test suite fails and names the icon missing on the server side

### Requirement: Illustrations
The client SHALL draw illustrations for empty and finished states in one calm style: inline SVG line drawings built only from the design tokens, with round line caps and joins and no gradients, shadows, text, raster images or external files.
- **Stroke weights:** two, a main line for the object and a fine detail line, with strokes in the muted text colour.
- **Fills:** the surface as the object fill and the sunken surface for ground shapes. At most one accent shape, filled with the theme's accent at low opacity and outlined in the accent text colour.
- **Motif:** every illustration SHALL sit inside an open loop, the illustrations' own motif, drawn in the fine line with its opening at the upper right, and its accent shape SHALL sit in or leave through that opening. The loop is not the brand mark and does not change when the mark changes.

Each illustration SHALL render correctly in light and dark themes and every colour theme by following the tokens, SHALL be decorative (hidden from assistive technology, the message is in the text beside it), SHALL fit a 160 by 120 px box, SHALL weigh at most 4 KB of markup, SHALL not animate when the user prefers reduced motion, and SHALL be shown as a story in the workbench in both themes. The empty-state pattern SHALL accept an illustration in place of its icon. The first illustration SHALL be Inbox zero: an empty tray with a paper plane leaving through the loop's opening.

#### Scenario: Follows the theme
- **WHEN** the user switches from the light theme to the dark theme and to another colour theme while the Inbox zero state is shown
- **THEN** the illustration's strokes and fill change with the tokens, and no colour stays from the previous theme

#### Scenario: Not read by a screen reader
- **WHEN** a screen reader reaches the Inbox zero state
- **THEN** it reads the heading "Inbox zero: every task has a place." and the action, and nothing for the illustration

#### Scenario: Style gate
- **WHEN** a contributor adds an illustration that uses a hard-coded hex colour or a raster image
- **THEN** the UI lint fails and names the file

#### Scenario: Weights and fills gate
- **WHEN** a contributor draws a line with a third stroke width, fills a shape with the canvas colour, or fills two shapes with the accent
- **THEN** the UI lint fails naming the file and the line

#### Scenario: Objects stand out in the dark theme
- **WHEN** an empty state is shown in the dark theme
- **THEN** the drawing's object is lighter than the canvas behind it, and the accent shape's outline is the bright accent

#### Scenario: Unchanged by the brand mark
- **WHEN** the brand mark changes to the tray mark
- **THEN** every illustration keeps its open loop and renders byte-identical markup to before

### Requirement: Tone scale
The four text tokens (strong, default, muted, faint) SHALL be the tone scale: the one way to make text or an icon quieter is to step down one tone. An icon SHALL take the tone of the text it accompanies. Screens and shared components SHALL NOT quiet text or icons with opacity utilities, alpha suffixes on text or border tokens, or a palette grey; the style lint SHALL refuse these, allowing a marked exception only for a dragged ghost, a disabled control and the overlay scrim. Dividers SHALL use the softer border token, container edges the border token and control edges the input border token.

#### Scenario: Quieting a metadata line
- **WHEN** a change wants a row's metadata quieter than its title
- **THEN** it uses the muted or faint tone and the lint passes

#### Scenario: Opacity on text
- **WHEN** a change sets `opacity-60` on a label or `text-default/70` on a count
- **THEN** the style lint in `make check` fails naming the file and line

#### Scenario: Disabled control
- **WHEN** a disabled button lowers its opacity with the documented allow marker
- **THEN** the lint passes and the control is still identifiable as disabled by assistive technology

### Requirement: Derived accent and palette steps
An accent theme SHALL declare only its accent, its bright dark-mode text colour and its on-accent colour; its hover, soft, soft text, focus and chart base steps SHALL be derived from those by fixed mix ratios declared once in the stylesheet. A palette hue SHALL declare one solid value per mode; its soft and text steps SHALL be derived the same way. A derived step MAY be overridden by an explicit value only next to a comment naming the pair it failed, and the number of such overrides SHALL be counted by a test so it cannot grow unnoticed. Neutrals SHALL NOT be derived from the accent.

#### Scenario: Adding a theme
- **WHEN** a contributor adds a `plum` theme by declaring its three values
- **THEN** every accent step exists in both modes, the contrast check measures them all, and no other stylesheet line is needed

#### Scenario: Changing a mix ratio
- **WHEN** the soft-step ratio is changed from 10 to 8 percent
- **THEN** every theme's soft surface changes together and the contrast check measures every theme against the new value

#### Scenario: Override is counted
- **WHEN** a hue's light text step misses 4.5:1 and is replaced by an explicit value with its comment
- **THEN** the test that counts overrides passes with the recorded number, and a second unexplained override fails it

#### Scenario: Neutrals do not follow the accent
- **WHEN** the user switches from the emerald to the violet theme in dark mode
- **THEN** the canvas, surfaces, text tones and borders keep exactly the same values

### Requirement: Moment motion tokens
The tokens SHALL include a spring easing curve (an ease-out that settles without overshoot, defined as a cubic bezier with no animation library) and a moment duration of 400 ms. The moment SHALL be zero under the no-motion attribute and SHALL fall under the reduced-motion rule. The motion foundation SHALL demonstrate both.

#### Scenario: No motion zeroes the moment
- **WHEN** the root carries `data-motion="none"` and an element transitions with the moment duration
- **THEN** it changes instantly

#### Scenario: Spring on a sheet
- **WHEN** a phone sheet opens with the spring curve at the emphasis duration
- **THEN** the sheet reaches its resting place within 250 ms without passing it, and under reduced motion it fades in without moving

### Requirement: Brand mark
OpenTodo SHALL have one brand mark and one wordmark, kept as SVG sources in the shared UI folder, from which every other brand asset is generated: the mark's source, and the wordmark's outlined shapes (the name "OpenTodo" in the bundled typeface's semibold, as paths, for files that are opened without that typeface). The mark SHALL be an open tray whose two upper ends turn inward, with a tick dropping into its opening. It is drawn as two strokes, the tray and the tick, on a 24-unit grid with a 2-unit stroke and round caps and joins. The tick SHALL stay within the tray's width, and the lips SHALL stay clear of the tick by at least the visible gap between the tick and the tray's sides. The mark is never a tick inside a closed square and never a generic checkbox. It SHALL exist in two variants:
- **mono**, for use in the interface: the tray in `currentColor` and the tick in the accent colour.
- **colour**, for icons on other people's surfaces (home screens, browser toolbars, store listings, launchers): the mark on a filled rounded square in the brand's dark slate, the tray in white and the tick in the accent.

The wordmark SHALL be the name "OpenTodo" set in the bundled interface typeface and SHALL never appear inside the mark. The mark SHALL stay legible at 16 px and SHALL be rendered by the app at 16, 20, 24 and 32 px only from the SVG. Platform files SHALL exist only where a platform requires them, and SHALL be generated by a script, never edited by hand:
- the web app manifest icons and the Apple touch icon;
- the extension icons;
- the iOS app icon, an opaque 1024 px image that fills its square;
- the Android launcher icon and notification icon, as vector drawables. The notification icon is the mono mark as one white silhouette on transparency;
- the brand kit in the repository's top-level `brand/` folder, for people using the logo outside the code: the mark alone for light and dark backgrounds and in one colour, the colour icon (rounded and square), the mark with the wordmark beside it for light and dark backgrounds, each as SVG and PNG; the colour icon at 16 to 1024 px; an avatar; a repository social preview and a default social card; and a README naming each file's use.

The mono mark SHALL meet 3:1 against every surface it is placed on in both themes and the high-contrast override. The colour mark's tray and tick SHALL each meet 3:1 against its own square. The source SVG SHALL be under 2 KB and carry the project's licence note.

#### Scenario: One source, every asset
- **WHEN** the brand script runs after the source SVG changes
- **THEN** the favicon, the 192 and 512 px manifest icons, the maskable icon, the Apple touch icon, the three extension icons, the iOS app icon, the two Android icons and every file of the brand kit are regenerated from the sources, a test compares each file against them and fails when one is stale, and no other brand file exists in the repository

#### Scenario: Legible at 16 px
- **WHEN** the workbench renders the mono mark at 16 px in light and dark
- **THEN** the tray and the tick are both distinguishable in the baseline image, the lips do not touch the tick, and the accessibility gate reports no contrast failure for the mark against the sidebar, canvas and surface tokens

#### Scenario: Mono follows the text
- **WHEN** the mark is placed in a row whose text tone changes on hover
- **THEN** the tray's stroke changes with the text and only the tick stays in the accent

#### Scenario: Colour variant on a home screen
- **WHEN** the app is installed on a phone with a maskable icon
- **THEN** the icon shows the mark on the slate square with the whole tray and tick inside the safe zone, and no part of either stroke is cut by a circular or squircle mask

#### Scenario: iOS app icon
- **WHEN** the iOS shell is built after the brand script ran
- **THEN** its app icon is the colour mark filling the square with no transparent pixel, as the App Store requires

#### Scenario: Android notification icon
- **WHEN** the Android shell posts a reminder notification
- **THEN** the status bar shows the mark's tray and tick as one white silhouette, and the launcher shows the colour mark

#### Scenario: Not a checkbox
- **WHEN** the mark is reviewed in the workbench's Brand story beside the row checkbox at the same size
- **THEN** the two are different shapes: the checkbox is a closed ring or a square, the mark is an open tray with a tick dropping into its opening

#### Scenario: The brand kit stays current
- **WHEN** a contributor adds a file to `brand/` by hand, or edits one
- **THEN** the brand test fails naming the file, and running the brand script restores the folder to exactly its generated files

#### Scenario: A lockup opened in a design tool
- **WHEN** someone opens `brand/svg/lockup-on-light.svg` on a computer without the interface typeface
- **THEN** the name reads "OpenTodo" in the same shapes as in the app, because the lockup draws the wordmark's outlines, not text

### Requirement: Illustration set
The client SHALL provide, in the illustration style, these named illustrations, each inside the open loop with its accent in the opening:

| Name | Object | Accent |
| --- | --- | --- |
| `inbox-zero` | an empty tray | a paper plane |
| `today-clear` | a mug with steam | the sun |
| `week-clear` | a desk calendar with seven open days | a kite |
| `project-new` | an open box with a sprout | the sprout's leaf |
| `day-done` | a closed notebook lying flat with its ribbon | a crescent moon |
| `trash-empty` | a bin with its lid on | a drifting leaf |

The empty Today, the empty Upcoming, a project with no open task, Done for today and the empty Trash SHALL show the matching one above their sentence. Each SHALL follow every rule of "Illustrations": tokens only, two stroke weights, one accent shape, 160 by 120 px, at most 4 KB, decorative, light and dark, every colour theme, and no animation under reduced motion. Each SHALL have a story in the workbench in both themes. A view SHALL name an illustration from this set only; naming an unknown one SHALL fail the type check.

#### Scenario: Empty Today
- **WHEN** Today has no task on any device
- **THEN** the `today-clear` drawing is shown above "Nothing due today." in the muted text colour, with the sun in the theme's accent at low opacity, and a screen reader reads only the sentence and the action

#### Scenario: Every theme
- **WHEN** the user switches to the dark theme and then to the violet colour theme while the empty Trash is shown
- **THEN** the bin's strokes follow the muted text colour and the leaf follows the new accent, with no colour left from before

#### Scenario: Style gate on the set
- **WHEN** a contributor adds a sixth drawing with a gradient or over 4 KB of markup
- **THEN** `make ui-lint` fails naming the file

### Requirement: Toast primitive
The client SHALL show at most one toast at a time, in the toast region (bottom centre on phones, bottom right from 640 px up, clear of the home indicator and the on-screen keyboard); a new toast SHALL replace the previous one. A toast SHALL hold one sentence naming what happened, written as the result ("3 tasks rescheduled", "Moved to Home"), at most two controls, Undo first when the action can be undone, and a close button that dismisses it. It SHALL stay five seconds after one task's action and ten after a batch; a named destructive action's offer MAY hold a longer window specified by the capability that raises it (bulk-actions' Trash offer holds fifteen), and a background failure message that has nothing to undo SHALL hold the one-action window and SHALL NOT show while an undo offer is up: it waits and takes the region when the offer leaves, its window starting when it is first shown. After Undo the toast SHALL show the result ("Undone.") for five seconds and then leave; the timer SHALL pause while the pointer is over the toast or focus is inside it and restart when both leave, and a control that disappears while it has focus SHALL not keep the toast paused. Tab SHALL reach its controls; focus SHALL never move into a toast on its own; `Ctrl`/`⌘`+`Z` outside a text field SHALL activate Undo while the toast shows; Escape with focus inside the toast SHALL dismiss it and return focus to where it was before. The toast SHALL be announced politely to assistive technology, except a background failure message, which SHALL be announced assertively. A toast SHALL never cover the element that has focus, whatever shows it (an action's toast, a failure message, a reminder, a break or daily check prompt): while a toast is shown, the focused element SHALL be scrolled clear of it where its scroller can go further; from 640 px up, when the region still overlaps the focused element, the toast SHALL move to the opposite corner, and below 640 px it SHALL move to the top of the screen until the focus is clear of the bottom again (WCAG 2.2 2.4.11); a toast that moved SHALL go back to its own place when the person taps or clicks outside it or the focus leaves for nothing. Under reduced motion a toast SHALL only fade. Toasts are device interface state and write nothing.

#### Scenario: Pause on hover
- **WHEN** a batch toast has shown for eight seconds and the user moves the pointer onto it and reads for ten seconds
- **THEN** the toast stays, and leaves two seconds after the pointer leaves

#### Scenario: Focused row stays visible
- **WHEN** the user completes the last row of a long list on a phone and a toast appears
- **THEN** the next row, now focused, is fully visible above the toast, and the list scrolls only as far as that needs

#### Scenario: Replacement
- **WHEN** the user completes one task and two seconds later deletes another
- **THEN** one toast reads "Deleted · Undo", the completion's offer is gone, and `Ctrl+Z` undoes the deletion

#### Scenario: Keyboard
- **WHEN** a toast with Undo and Open is shown and the user presses Tab
- **THEN** focus moves to Undo, Tab again moves to Open, Enter activates the focused control, and the toast did not take focus by itself

#### Scenario: Reduced motion
- **WHEN** the system prefers reduced motion and a toast appears and leaves
- **THEN** it only fades in and out, with no movement

#### Scenario: The result of Undo leaves
- **WHEN** the user completes a task, clicks Undo in the toast and moves the pointer away
- **THEN** the toast reads "Undone." and leaves five seconds later

#### Scenario: Dismiss
- **WHEN** a toast is shown and the user activates its close button, or tabs into it and presses Escape
- **THEN** the toast leaves at once, and after Escape focus is back on the element that had it before

#### Scenario: A failure message waits for the undo offer
- **WHEN** a focus session's time entry fails while a bulk Trash offer is showing
- **THEN** the failure message does not render, and when the offer leaves (undo, dismiss or expiry) the message takes the toast region with its full five-second window

#### Scenario: A failure message starts its window when shown
- **WHEN** a failure message is raised while an undo offer shows, and the offer leaves four seconds later
- **THEN** the message shows for its full five seconds from that moment

#### Scenario: A failure message clears the focused element
- **WHEN** the failure message appears while a text field has focus and the region would cover it
- **THEN** the message moves to the opposite corner instead of covering the field

#### Scenario: A failure message hold resets
- **WHEN** the user dismisses the failure message while its close button has focus and a new failure message is raised
- **THEN** the new message is not held by the previous focus and expires after five seconds

#### Scenario: Escape dismisses a failure message
- **WHEN** the failure message is shown and the user presses Escape with focus inside it
- **THEN** the message leaves and focus returns to the element that had it before

#### Scenario: A named destructive offer holds longer
- **WHEN** the user trashes twelve tasks in one batch
- **THEN** the offer names the action, holds Undo for fifteen seconds and offers "Show Trash" as its second control

#### Scenario: A reminder over the focused row on a phone
- **WHEN** a reminder toast is shown at the bottom of a 360 px screen and the user tabs to the last row of Today, which it covers
- **THEN** the list scrolls the row clear of the toast, or, at the end of the list, the toast moves to the top of the screen until focus moves back up

#### Scenario: A moved toast goes back on a tap
- **WHEN** a reminder moved to the top of a phone for keyboard focus and the person then taps a section's menu under it
- **THEN** the reminder returns to the bottom before the tap lands, and the menu opens

### Requirement: Motion sequences in the workbench
The workbench SHALL have a Foundations motion story set showing the completion sequence on a row and on a card, the repeating-task completion, a list reflow and each overlay entrance, each playable with a control, in both themes. An automated check in the interface check SHALL open these stories with reduced motion emulated and fail if any running animation changes `transform`, `height`, `width` or `translate`, and SHALL open them with the no-motion attribute and fail if any animation runs at all.

#### Scenario: A movement sneaks past reduced motion
- **WHEN** a contributor adds a 200 ms slide to a toast without a reduced-motion rule and runs the interface check
- **THEN** the check fails naming the story and the animated property

#### Scenario: Stories render in both themes
- **WHEN** the motion stories are opened in light and in dark
- **THEN** every sequence plays and the accessibility gate passes on each story

### Requirement: Screen inventory
The repository SHALL keep one machine-readable inventory of the web app's screens: every route of the router, every settings section, the overlays reachable from each screen (dialogs, sheets, popovers, the task panel and its tabs), the display routes, the signed-out screens, the capture screen, the start guide, the command palette and the sequence spotlight. Each entry SHALL name the seed state it needs, its frequency of daily use (daily, weekly or rare), whether it is a core screen, and the name it has in the automated layout check or the reason it is not in it. A test SHALL fail when a router view is missing from the inventory, when an entry names a layout-check screen that does not exist, or when a core entry has no frequency.

#### Scenario: New route without an inventory entry
- **WHEN** a change adds a `view` to the router and no inventory entry names it
- **THEN** the inventory test fails naming the view

#### Scenario: Entry outside the layout check
- **WHEN** an inventory entry is not in the layout check's list and gives a reason
- **THEN** the inventory test passes and the audit tour still opens the entry

#### Scenario: Stale layout-check name
- **WHEN** an inventory entry names a layout-check screen that was renamed
- **THEN** the inventory test fails naming the entry and the missing screen

### Requirement: Audited interface rules
Every screen of the web app SHALL satisfy, at 360, 768 and 1280 px wide, in light and dark, in every shipped interface language: no horizontal scrolling outside designated regions; every interactive control at least 24 × 24 CSS px with a fine pointer (inline links in running text and controls whose spacing to every neighbour is at least 24 px excepted) and at least 44 × 44 px on a touch screen; the token focus ring visible on every focusable element when it receives keyboard focus; truncated text carrying its full text in an accessible name, a tooltip or a nearby element; no two visible interactive controls overlapping by more than 4 px; a cumulative layout shift of at most 0.1 from navigation to idle; and, when reduced motion is requested, no running animation or transition that moves or scales an element. The audit tour SHALL measure each rule and report every violation with the screen, width, theme, language and element.

#### Scenario: German label overflows
- **WHEN** a settings row's German label makes the row wider than a 360 px viewport while the English one fits
- **THEN** the audit reports a horizontal-overflow violation naming the screen, the language and the element

#### Scenario: Small control with a fine pointer
- **WHEN** a screen at 1280 px has a 20 × 20 px button with another control 8 px beside it
- **THEN** the audit reports a target-size violation for that button

#### Scenario: Focus without a ring
- **WHEN** a focusable element on a screen shows no visible change when it receives keyboard focus
- **THEN** the audit reports a focus-visibility violation naming the element

#### Scenario: Truncated title without its full text
- **WHEN** a project name is cut with an ellipsis and neither its accessible name, a tooltip nor a nearby element carries the full name
- **THEN** the audit reports a truncation violation

#### Scenario: Movement under reduced motion
- **WHEN** reduced motion is requested and completing a task still slides the row
- **THEN** the audit reports a reduced-motion violation naming the screen and the animated element

### Requirement: Focus visibility in the accessibility gate
The accessibility gate on stories SHALL, for every core-screen story, move keyboard focus through every focusable element and SHALL fail when an element receives focus without the token focus ring becoming visible, naming the story, the theme and the element.

#### Scenario: Control with its own focus style
- **WHEN** a core-screen story contains a control that removes the outline on focus and draws nothing else
- **THEN** the UI check fails naming the story, the theme and the control

#### Scenario: Every control shows the ring
- **WHEN** every focusable element of the core-screen stories shows the token focus ring on keyboard focus
- **THEN** the focus-visibility pass reports no failure

### Requirement: Filled blocks and bars
A calendar block, a month or plan row and a timeline bar that stand for a task SHALL be drawn with the soft step of the task's project hue as fill, the solid step as a 3 px edge on the leading side, and the strong text tone; the edge SHALL meet 3:1 against the grid or page it sits on and the text SHALL meet 4.5:1 against the fill in both themes, checked by the token contrast test for every palette hue. Blocks that stand for something the user cannot act on in the view (a subscribed event, a projected occurrence) SHALL NOT use a hue fill; a projected occurrence keeps its dashed outline and an event uses the sunken fill with a hatched edge. A filled block on a day before today SHALL be dimmed to the faint tone with its fill mixed toward the surface, so the past is quieter than the present.

#### Scenario: Every hue passes
- **WHEN** the token contrast test runs
- **THEN** for each of the twelve palette hues the solid step measures at least 3:1 against the canvas and the surface, and the strong text at least 4.5:1 against the soft step, in light and in dark

#### Scenario: Dimmed past keeps contrast
- **WHEN** a block is dimmed as past
- **THEN** its title still measures at least 4.5:1 against its lightened fill, checked by the same test with the faint tone

### Requirement: Pointer on clickable elements
With a mouse or trackpad, every element that does something when clicked SHALL show the pointing-hand cursor: enabled buttons, elements with the button, menu item, tab or option role, disclosure summaries, labels of controls, links and task rows. The rule SHALL be one base style at zero specificity, so a component can still choose another cursor that means something (grab for a draggable block, text for an editable field, not-allowed for a disabled control, progress while busy). A disabled control SHALL NOT show the hand. The interface lint SHALL fail on a component that sets the default or auto cursor without a written reason on that line or the line above.

#### Scenario: A button shows the hand
- **WHEN** the pointer rests on an enabled button, a menu item, a sidebar entry or a tab
- **THEN** the cursor is the pointing hand

#### Scenario: A task row shows the hand
- **WHEN** the pointer rests on the empty area of a task row in a list
- **THEN** the cursor is the pointing hand, and a click there opens the task

#### Scenario: Disabled and draggable keep their own cursor
- **WHEN** the pointer rests on a disabled button, or on a calendar block that can be dragged
- **THEN** the cursor is not-allowed on the button and the grab hand on the block

#### Scenario: Default cursor without a reason
- **WHEN** a change adds `cursor-default` to a button in `web/src` without a reason on that line
- **THEN** the interface lint fails naming the file and line

### Requirement: Precision surface tokens
The tokens SHALL include, in light, dark and high contrast, a popover surface (menus, popovers, tooltips, sheets, the palette), a hover tint (rows, navigation and buttons), a selected surface (the selected navigation item, an active tab or tool), a selected-row surface, and a strong hairline (popover and selected-card edges). Every text tone SHALL meet 4.5:1 on the popover, hover and selected-row surfaces; on the selected surface the strong, default and muted tones SHALL meet 4.5:1 and the faint tone SHALL NOT be used. The neutrals SHALL be a flat cool slate, darker in dark mode than the content surface they hold, and SHALL NOT be derived from the accent. Control edges SHALL keep the input border token, which meets 3:1.

#### Scenario: Pairs are measured
- **WHEN** the token contrast test runs
- **THEN** it measures every text tone on the popover, hover and selected-row surfaces and the strong, default and muted tones on the selected surface, in light, dark and high contrast, and fails naming the pair when one is under its minimum

#### Scenario: Faint text on the selected item
- **WHEN** a change shows a count in the faint tone on the selected navigation item
- **THEN** the change is out of the design system: the active item's count uses the muted tone

#### Scenario: Neutrals ignore the accent
- **WHEN** the user switches the accent theme from emerald to violet in dark mode
- **THEN** the canvas, the content surface, the popover, hover, selected and selected-row surfaces and the strong hairline keep exactly the same values

### Requirement: Status dot
The design system SHALL offer a status dot: a small round dot in one of five tones (ok, warning, danger, busy, off) followed by a word that states the status, so the meaning never rests on colour alone. The dot SHALL be hidden from assistive technology and the word SHALL be read. A busy dot MAY pulse, and SHALL NOT move when reduced motion is requested. State such as on or off, working or failing, configured or not SHALL use a status dot; a category such as a role or a token scope SHALL keep a badge.

#### Scenario: Read as a word
- **WHEN** a screen reader reaches a webhook whose last delivery failed
- **THEN** it reads "Failing" and nothing for the dot

#### Scenario: Reduced motion
- **WHEN** reduced motion is requested and a backup is running
- **THEN** the busy dot is shown without the pulse

#### Scenario: Story in both themes
- **WHEN** the status-dot story is shown in light and in dark
- **THEN** each of the five tones shows its dot and word, and every word meets the text contrast minimum

### Requirement: Grey selection, accent for state
A row or item the user is on (the keyboard cursor, the selected row, the current item of a list such as the workspace list, a time list or the sidebar's footer buttons) SHALL use the selected-row surface for rows and the selected surface with the strong text tone for items, never the accent tint; the selection bar above a list SHALL use the selected surface. The accent tint SHALL be kept for state: a bulk tick, a bordered choice card showing the value the user picked, a highlighted linked comment, done and now. A page header that introduces a step (as in the weekly review) SHALL NOT be tinted. A heading that receives focus from code so a screen reader announces it, and that is not a Tab stop, SHALL NOT draw a focus ring.

#### Scenario: Selected row in the Trash
- **WHEN** the user moves the cursor to an item in the Trash, in light or dark
- **THEN** the row uses the selected-row surface, the same as a selected task row, and no green tint

#### Scenario: Selection bar
- **WHEN** three tasks are ticked
- **THEN** "3 selected · Actions · Clear" sits on the grey selected surface with no accent border, and the ticked rows keep their accent tint

#### Scenario: Weekly review step
- **WHEN** the weekly review moves to a new step
- **THEN** its header has no tint, its icon sits on the raised surface in the muted tone, the step title receives focus for a screen reader, and no focus ring is drawn around it

### Requirement: Breakpoints follow the text size
Every layout decision a script makes from the viewport width (phone or desktop header, drawer or sidebar, the task split, two-column settings, toast and overlay placement) SHALL use the same rem breakpoints as the stylesheet (40, 48 and 64 rem), so a browser text size other than the default moves script and stylesheet breakpoints together. The stylesheet's own media queries and the breakpoints written into class names SHALL be in rem as well. At a browser text size of 20 and 24 px, at 360 and 1280 px wide, the screens SHALL show no content running off the screen, no control squeezed below a readable width and no overlapping controls caused by the text size: where a row cannot hold its parts, the parts SHALL wrap (a field to its own line, a badge under a name, a mode switch to a second line) rather than shrink. This holds for the screens of `precision-polish` and for Settings in every section, Statistics, Focus, the Loop home, the task page, the command palette and quick add, the dialogs and menus, sign-in and display mode. At the default text size of 16 px the layout SHALL be unchanged. A control whose label would push a page title off a phone at a large text size MAY keep only its icon below 21 rem of viewport, keeping its accessible name; this includes the phone header's Process with its count.

#### Scenario: Large text between 768 and 960 px
- **WHEN** the browser's text size is 20 px and the window is 900 px wide
- **THEN** the app uses the phone layout with the drawer, as the stylesheet does, and the sidebar is reachable from the menu button

#### Scenario: Large text on a 1100 px window
- **WHEN** the browser's text size is 20 px and the Inbox is opened in a 1100 px window
- **THEN** selecting a task opens its page instead of docking it beside the list, because the detail pane is not shown below 64 rem

#### Scenario: Process on a phone with large text
- **WHEN** the Inbox is opened at 360 px with the browser's text size at 24 px
- **THEN** the Process button shows its icon only, its accessible name is still "Process", and the page title "Inbox" is readable beside it

#### Scenario: Date picker on a phone with large text
- **WHEN** the When popover is opened at 360 px with the browser's text size at 24 px
- **THEN** all seven weekday columns of the month grid are on screen, each day still a 44 px touch target

#### Scenario: Share dialog with large text
- **WHEN** the Share dialog is opened at 360 px with the browser's text size at 24 px
- **THEN** the email field takes its own line and the role and Share sit under it

#### Scenario: Statistics with large text
- **WHEN** Statistics is opened at 360 px with the browser's text size at 20 px
- **THEN** the tiles are one column, and at the default text size they stay two columns

### Requirement: Tab rows scroll only sideways
A tab row SHALL scroll only sideways, and only when it is wider than its space, keeping the selected tab in view. It SHALL never scroll vertically nor show a vertical scrollbar, at any width, zoom or text size. The selected tab's underline SHALL be shown at its full thickness on the row's baseline. This holds for every tab row built from the shared tabs, wherever it is used.

#### Scenario: No vertical scrollbar on a tab row
- **WHEN** a tab row of four tabs is shown on a desktop browser and fits its space
- **THEN** the tab row shows no scrollbar, cannot be scrolled vertically by wheel or touch, and the selected tab's underline is drawn at its full thickness on the row's baseline

#### Scenario: A narrow tab row still scrolls sideways
- **WHEN** a tab row is wider than the screen at 360 px and the last tab is selected
- **THEN** the row scrolls sideways to show the selected tab, and still cannot be scrolled vertically

#### Scenario: Larger text
- **WHEN** the browser's text size is 24 px and the task panel is open
- **THEN** the tab row grows to fit its tabs and shows no vertical scrollbar

### Requirement: Custom accent meets every accent contrast pair
The derivation of a custom accent (OpenSpec `appearance-preferences` "Custom accent colour") SHALL produce values for which every contrast pair the contrast check holds for an accent-derived token, on either side of the pair, reaches its target in light and in dark mode, measured as the check measures: mixes resolved and translucent tokens composited over their surface. The derivation SHALL use the same mix ratios the stylesheet declares. `make check` SHALL prove this over a fixed sweep of input colours covering the hue circle at several lightness and chroma levels, plus black, white and greys, and SHALL pin the exact derived values of a list of input colours in shared test vectors, failing with the input, the mode, the pair and the measured ratio. The same sweep SHALL check that no derived accent is closer to the danger or priority-1 colour of its mode than the built-in Rose theme is, and that every built-in theme passes that check unchanged.

#### Scenario: A mix ratio change breaks a custom accent
- **WHEN** a contributor changes the soft-step ratio so that some derived custom accent's soft text falls to 4.3:1 on its soft surface in dark mode
- **THEN** the contrast check in `make check` fails naming the input colour, the mode, the pair and the ratio

#### Scenario: Vectors pin the derivation
- **WHEN** a change to the derivation alters the derived light accent of `#ffe066`
- **THEN** the vector test fails showing the expected and the derived value, and the change must update the vectors on purpose

#### Scenario: Built-in themes pass the red guard
- **WHEN** the sweep runs
- **THEN** the eight built-in themes pass the distance check from the danger and priority-1 colours without any hue turn

### Requirement: Fields never zoom the screen on touch
On a touch screen every text input, text area, select and editable area, and the text inside an editable area, SHALL be at least 16 px, so focusing it never makes the browser zoom in. The desktop sizes SHALL stay as they are, and the app SHALL never turn off pinch zoom: pinch zoom stays available on every screen. On a device whose primary pointer is coarse, a double tap SHALL NOT zoom the page: every element SHALL allow panning and pinch zoom but not double-tap zoom, except where an element turns touch gestures off itself (a drag handle, a sheet grip, the notes graph). When the on-screen keyboard closes, a document the browser left scrolled SHALL return to its place unless the person has zoomed in. The layout check SHALL fail on any such field under 16 px on any screen or overlay.

#### Scenario: Quick add on an iPhone
- **WHEN** a person taps the quick add field in the installed app on an iPhone
- **THEN** the keyboard opens without the screen zooming in, and after it closes nothing scrolls sideways and no gap is left under the app

#### Scenario: Desktop is unchanged
- **WHEN** the same field is shown with a mouse at 1280 px
- **THEN** it keeps its 13 px text

#### Scenario: A small field fails the check
- **WHEN** a field with 13 px text is on a screen in the layout check's touch emulation
- **THEN** the check fails naming the screen, the field and its size

#### Scenario: Turning off pinch zoom on a phone
- **WHEN** a person turns off "Allow pinch zoom" in Appearance on their phone
- **THEN** pinch zoom no longer zooms the app on that device, their other devices keep it, and fields are still at least 16 px so focusing one does not zoom

#### Scenario: A double tap on a row
- **WHEN** a person taps a task row twice quickly on a phone
- **THEN** the page does not zoom in, and a pinch still zooms it

#### Scenario: Drag handles keep their gestures
- **WHEN** a person drags a task by its handle on a phone
- **THEN** the drag works as before, because the handle's own `touch-action: none` overrides the base rule

### Requirement: Brand assets outside the app
Every file that shows the OpenTodo mark outside the running app SHALL be generated from the brand source by the brand script and recorded in its stamp, never made by hand: the deploy catalogues' icons and logos in every format a store asks for (including a JPEG logo and a wide logo of about 250 × 100 for the Home Assistant add-on), the AI assistant plugin's icon, and the brand kit's store images, including a 1024 × 500 Google Play feature graphic without an alpha channel. A test SHALL fail on an image named as an icon or a logo under the web app's public folder, the extension, the Obsidian plugin, the native shells, the deploy templates or the README screenshots that the script does not write. The docs pages' social image SHALL be the brand kit's default social card, a file the same site bundle ships.

#### Scenario: A hand-made logo is added to a deploy template
- **WHEN** someone adds `deploy/example/logo.png` without adding it to the brand script
- **THEN** the brand test fails and names the file

#### Scenario: The Home Assistant add-on's images
- **WHEN** the brand script runs
- **THEN** the add-on's `icon.png` is the colour icon at 128 × 128 and its `logo.png` is the lockup on the slate rounded rectangle at 250 × 100

#### Scenario: A docs page is shared
- **WHEN** a docs page from the site bundle is shared as a link
- **THEN** its `og:image` names `/brand/kit/png/og-default-1200x630.png`, which the same bundle ships in `brand/kit/png/`

### Requirement: Quick add field surface
The quick add in its `line` presentation SHALL draw its field as a bar on the surface token with a clear default border, the popover radius and a soft lift, and, while its input has focus, an edge mixed toward the accent with a faint accent halo (the field's focus indicator, at least 3:1 against the page). Its lead SHALL be a filled accent `+`, 20 px, the size of a task's circle. In a list's sticky row and in the quick add panel the bar SHALL be 44 px tall with 12 px around the `+` on the left, top and bottom, SHALL reach just past the list's edge so the `+` is centred on the tasks' circles and the text starts where the titles start, and SHALL keep one line of room under it at all times, so focusing, typing and chips never move the list. Every button in the row SHALL show a focus ring when reached by keyboard. All colours SHALL come from tokens, so the bar follows the light, dark and system themes; in the high-contrast presentation the default border SHALL remain. The list pages' sticky quick add row SHALL have no divider under it and SHALL keep an opaque page surface behind the bar, so rows scrolling under it never show through. The read-only quick add of a viewer SHALL use the same bar, dimmed, with its note beneath. The presentation SHALL change nothing about parsing, suggestions, dictation, paste-to-tasks or shortcuts. The command bar and the phone sheet presentations SHALL be unchanged. The surface is device interface state: it writes no op and behaves the same offline and on every device.

#### Scenario: The field is recognisable in dark mode
- **WHEN** the Today view is shown in the dark theme
- **THEN** the quick add bar has a visible border and the filled `+`, and the contrast gate on the story passes

#### Scenario: Focus
- **WHEN** the user presses `q` to focus the field
- **THEN** the bar's edge turns toward the accent with a faint halo while the input has focus, and typing and chips behave exactly as before

#### Scenario: Lined up with the list
- **WHEN** Today is shown at 1280 px
- **THEN** the `+` is centred on the tasks' circles, the placeholder starts where the titles start, and the bar is 44 px tall

#### Scenario: Every line use matches
- **WHEN** the quick add appears on a project page, the Inbox catch in review and the first-run screen
- **THEN** each draws the same bar, and the palette and phone sheet look as they did

#### Scenario: High-contrast theme
- **WHEN** the high-contrast theme is on
- **THEN** the bar is bordered with the default border

#### Scenario: Sticky row over scrolling rows
- **WHEN** a long list is scrolled at 1280 px
- **THEN** the bar stays under the page header on an opaque surface with no divider, and no row shows through beside or behind it

#### Scenario: Viewer of a shared project
- **WHEN** a viewer opens a project they cannot edit
- **THEN** the disabled bar has the same shape, dimmed, with the read-only note under it

### Requirement: Glyphs outside the bundled typeface
Characters the bundled typeface does not cover SHALL render from the system font stack on the device. The app SHALL NOT download a font to cover them and SHALL NOT request a font from any host other than the user's own server. An installed app SHALL keep rendering those characters offline from fonts the device already has.

#### Scenario: Simplified Chinese on a fresh browser
- **WHEN** the interface language is Simplified Chinese and the app loads
- **THEN** Chinese glyphs are visible, no font request leaves the user's server, and the first load contains no Chinese font file

#### Scenario: Offline
- **WHEN** the installed app is opened with no network and the interface language is Simplified Chinese
- **THEN** Chinese glyphs still render from the device's own fonts

### Requirement: Line breaking follows the document language
Notes and multiline titles SHALL break lines by the document language's rules. A line SHALL NOT start with punctuation that the language keeps with the preceding character. A single-line title that does not fit SHALL end in an ellipsis, including a title with no spaces, and the full title SHALL remain available as the audited interface rules require for any truncated text.

#### Scenario: Punctuation stays with the previous character
- **WHEN** a note written in Simplified Chinese wraps, and a line would otherwise start with `。` or `，`
- **THEN** that punctuation stays on the previous line

#### Scenario: A title with no spaces
- **WHEN** a task title is Simplified Chinese, contains no spaces and is wider than its row
- **THEN** the row ends the title with an ellipsis and the full title is still available

### Requirement: Radio group
The design system SHALL offer a radio group: one labelled group of two to six options of which exactly one is chosen, each option with a label and an optional description of at most 60 characters. It SHALL come in two forms: cards, where each option is a bordered block with the chosen one marked in the accent and a check, for choices whose options need a sentence; and a compact list for short options. The group SHALL have radio group semantics: arrow keys move the choice and focus among options, Tab enters and leaves the group at the chosen option, Space chooses the focused option. A disabled option SHALL be skipped by the arrow keys and SHALL say why in its description. The radio mark SHALL use the accent, never the platform's colour.

#### Scenario: Keyboard
- **WHEN** a keyboard user tabs into a radio group of three options with the second chosen and presses the down arrow
- **THEN** focus and the choice move to the third option, and Tab leaves the group

#### Scenario: Read as a group
- **WHEN** a screen reader reaches the group
- **THEN** it reads the group's label, the chosen option's label and description, and its position ("2 of 3")

#### Scenario: Story in both themes
- **WHEN** the radio group story is shown in the card and the list form, in light and in dark, at 1280 and 375 px
- **THEN** the chosen option is marked by the accent and a check, a disabled option is visibly dimmed with its reason, and the accessibility gate passes

### Requirement: Number input
The design system SHALL offer a number input: a text field that accepts whole or decimal numbers within a range, with its unit shown after the value inside the field ("25 MB", "15 min", "4 sessions"), and an optional "No limit" choice beside it that clears and disables the field. A value outside the range SHALL show the field's error with the range ("Between 1 and 500 MB") and SHALL NOT be saved. On touch screens the field SHALL open the numeric keyboard and SHALL not zoom the screen. The arrow keys SHALL step the value by its step within the range.

#### Scenario: Unit after the value
- **WHEN** the owner opens Attachments
- **THEN** the maximum file size field reads "25" with "MB" after it inside the field, and no "MB" is needed in the label

#### Scenario: Out of range
- **WHEN** the user types 0 into a field whose range is 1 to 500
- **THEN** the field shows "Between 1 and 500 MB" as its error, is marked invalid, and Save stays disabled

#### Scenario: No limit
- **WHEN** the user checks "No limit" next to the per-account storage field
- **THEN** the field is cleared and disabled, and the saved value means no limit

#### Scenario: Story in both themes
- **WHEN** the number input story is shown in light and in dark at 1280 and 375 px
- **THEN** the unit, the range error and the No limit choice are visible and the accessibility gate passes

### Requirement: Icon and colour pickers on touch
On a touch screen (a coarse pointer) every icon of the icon picker, "No icon" included, and every colour swatch of the palette swatches and of the colour picker SHALL be a target of at least 44 × 44 px, and no two of them SHALL overlap. The icon grid SHALL hold as many columns of at least 44 px as its width allows, all the same width, and the palette swatches SHALL be laid out by the same rule, so swatches above an icon grid stand in its columns. The arrow keys SHALL move through the icon grid as it is drawn: Up and Down by one drawn row, whatever the number of columns. In a phone's sheet the picker's search field SHALL sit inside the sheet with the same inset on both sides, its left edge in line with the sheet's title, and the sheet SHALL NOT scroll sideways. The search field SHALL stay unfocused when the picker opens by touch, as "A sheet keeps the on-screen keyboard down until a field is asked for" requires. With a fine pointer the pickers SHALL keep their layout: 36 px icon cells in eight columns and 20 px palette swatches. This is presentation only: it reads and writes no data and behaves the same offline; what a pick writes is unchanged and converges as before.

#### Scenario: A new project's appearance on a small phone
- **WHEN** the user opens Appearance in the sidebar's new project form on a 360 px touch screen
- **THEN** the icons are seven to a row, each 44 × 44 px, the swatches stand in the same seven columns, and the "Search icons" field starts 16 px from the left edge and ends 16 px from the right

#### Scenario: A larger phone
- **WHEN** the same sheet is open on a 390 px touch screen
- **THEN** the icons are seven to a row, each at least 44 px wide and 44 px high, with the same gap between every two neighbours

#### Scenario: The icon step of a menu
- **WHEN** the user opens a project's menu on a 360 px touch screen and chooses Icon…
- **THEN** the field and the grid have the same edges as in the new project's sheet, and the field is not focused

#### Scenario: Arrow keys on a narrower grid
- **WHEN** the grid is drawn seven columns wide and the user presses Down in the search field on the first icon of a category
- **THEN** the active icon is the one drawn under it, the eighth of that category

#### Scenario: The theme editor's colour picker
- **WHEN** the user opens a colour of a theme on a 360 px touch screen
- **THEN** the swatches are six to a row and each is at least 44 × 44 px

#### Scenario: With a mouse
- **WHEN** the user opens Appearance in the new project form on a 1280 px screen with a mouse
- **THEN** the icons are 36 px cells in eight columns and the swatches 20 px, where they were before

### Requirement: Designed pressed states on touch
On a touch screen (a coarse main pointer) the controls a phone uses most SHALL show a pressed colour from the design tokens while a finger is on them, and SHALL return to their resting look at release:

- **The selected surface** for a tab of the tab bar, a row of the drawer or sidebar, a menu item, and a task row's own controls: the checkbox, Show details, the subtask chevron and the grip. A destructive menu item SHALL take the soft danger colour instead.
- **The darker accent** (the accent's hover colour) for the floating add button.
- **The selected-row surface** for a task row, while the finger is on the row's body (the part that opens the task). A press on a control inside the row SHALL tint that control and not the row, and the tint of a hold that arms the row's menu SHALL replace the pressed one.

A control with a designed pressed state SHALL NOT also dim: the generic dim ("Touch behaves like an app") is the fallback for every control without one. The pressed colour SHALL appear without a transition, so it is the same when the system asks for reduced motion. The colour of a row control's 44 px target SHALL stay within 28 px around its glyph, so it never covers the title or the control beside it. A disabled control SHALL show no pressed state.

The colours SHALL come from the theme's tokens, so light, dark, high-contrast and custom themes each show their own. With a mouse or trackpad as the main pointer nothing SHALL change: hover, focus and pressed states stay as they were. This is presentation only: nothing is stored or synced, and it is the same offline.

#### Scenario: Pressing a tab
- **WHEN** a person puts a finger on Today in the tab bar on a phone
- **THEN** the tab shows the selected surface at full opacity while the finger is down, and its resting look when the finger lifts

#### Scenario: Pressing the add button
- **WHEN** a person puts a finger on the add button on a phone
- **THEN** the button shows the darker accent at full opacity, not a dimmed accent

#### Scenario: Pressing a menu item
- **WHEN** a menu is open as a sheet on a phone and a person puts a finger on Delete
- **THEN** the item shows the soft danger colour, and any other item shows the selected surface

#### Scenario: Pressing a row's body
- **WHEN** a person puts a finger on a task's title in the Inbox on a phone
- **THEN** the whole row shows the selected-row surface and the title keeps its full opacity

#### Scenario: Pressing a row's checkbox
- **WHEN** a person puts a finger on a task's checkbox on a phone
- **THEN** a 28 px circle of the selected surface shows around the checkbox, the title beside it is not covered, and the row is not tinted

#### Scenario: A control without a designed state
- **WHEN** a person puts a finger on a label chip on a phone
- **THEN** the chip dims while the finger is down, as before

#### Scenario: A mouse is unchanged
- **WHEN** a person presses a tab, a menu item or a row with a mouse in a 360 px window
- **THEN** the control looks as it did before this change

### Requirement: Touch behaves like an app
On a touch screen (a coarse main pointer: the Android and iOS apps, the installed web app, a phone's or tablet's browser) the app SHALL behave as an app made for touch:

- **No browser tap highlight.** Tapping a control SHALL NOT paint the browser's highlight over it; the control's own pressed state is the only feedback, and every control has one: a control without a pressed colour of its own SHALL dim while a finger is on it.
- **Chrome is not text.** A long press SHALL NOT select text in, or lift the system callout from, the app's chrome: every button, tab, menu item, option, switch and disclosure, every navigation landmark (the tab bar, the sidebar's lists, breadcrumbs), the phone bar, the sidebar and a page's header.
- **Content stays text.** Everything else SHALL stay selectable and copyable: the title in the task view, notes, comments, descriptions, the links inside them, and every text field and editable area, including one inside chrome (a title being renamed in a header). The expanded row's notes and facts line stay selectable as before.
- **The page does not move.** The page itself SHALL NOT bounce, show the pull glow or trigger the browser's pull to reload. Scrolling inside lists, sheets, menus and the drawer SHALL be unchanged, the containment of sheets and the drawer SHALL still hold, and a scroller SHALL still receive every touch event when it is at its top or end.
- **Zoom stays.** The app SHALL NOT turn off pinch zoom or text scaling: no `user-scalable=no`, no `maximum-scale`, and no `touch-action` on the page that blocks pinch.

With a mouse or trackpad as the main pointer, selection, callouts and the browser's overscroll (such as a swipe back in history) SHALL stay as they were. This is presentation only: nothing is stored or synced, and it is the same offline. The layout check SHALL fail on any screen or overlay where the page does not end the overscroll chain, zoom is turned off, a visible control or navigation can be text-selected, or a visible field, editable area or comment cannot.

#### Scenario: Long press on a tab
- **WHEN** a person holds a finger on Upcoming in the tab bar on a phone
- **THEN** no word is selected, no callout or selection handles appear, and lifting the finger opens Upcoming

#### Scenario: Copying from a comment
- **WHEN** a person holds a finger on a word in a comment or in a task's notes on a phone
- **THEN** the word is selected with the system's handles and Copy, as in any text

#### Scenario: The task's title
- **WHEN** a task is open on a phone and the person holds a finger on its title
- **THEN** the title's text can be selected and copied

#### Scenario: Pulling the list past its top
- **WHEN** the Inbox is at its top on a phone and the person drags down
- **THEN** the app's bars stay where they are, no glow or bounce of the page shows, and the browser does not reload the app

#### Scenario: A sheet still scrolls by itself
- **WHEN** a long sheet is open on a phone and the person scrolls it to its end and keeps dragging
- **THEN** the sheet stops and the list behind it does not scroll

#### Scenario: Pinch zoom
- **WHEN** a person pinches out on any screen on a phone
- **THEN** the screen zooms in

#### Scenario: A mouse is unchanged
- **WHEN** the app is open at 1280 px with a mouse
- **THEN** a button's label and a page's title can be selected by dragging as before, and the browser's own overscroll gestures work

#### Scenario: A selectable control fails the check
- **WHEN** a button on a screen of the layout check's touch emulation can be text-selected
- **THEN** the check fails naming the screen and the button

### Requirement: Pressed feedback waits for a tap
On a touch device the pressed look of a control SHALL appear only after the finger has rested on it for 60 ms, SHALL NOT appear when the touch turns into a scroll within that time, and SHALL be shown only on the innermost interactive element under the finger, not on the rows or cards that contain it. Lifting the finger SHALL remove it at once. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: A scroll that starts on a row
- **WHEN** a person puts a finger on a task row and starts scrolling within 60 ms
- **THEN** the row never shows its pressed look

#### Scenario: A button inside a row
- **WHEN** a person presses the completion circle of a row and holds it for 100 ms
- **THEN** the circle shows its pressed look and the row does not

### Requirement: Hover and focus follow the input in use
A hover look SHALL only apply on a device whose pointer can hover. A focus ring SHALL be drawn when focus comes from a keyboard, a mouse or a trackpad, or from assistive technology, and SHALL NOT be drawn when focus comes from a tap. A field focused by a tap SHALL still show that it is focused by its border and caret. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: A tap on a switch
- **WHEN** a person taps a switch on a phone
- **THEN** the switch changes and no focus ring or hover look stays on it

#### Scenario: Tab after taps
- **WHEN** a person who has been tapping presses Tab on an iPad's hardware keyboard
- **THEN** the focused control shows its focus ring

### Requirement: Haptics for switches, segments, failures and lifts
With haptics on, a switch flipped by touch and a segment chosen by touch SHALL play `selection`, a failure toast SHALL play `error`, and lifting a row to drag it SHALL play `tick`. Keyboard changes and changes made by the app itself SHALL NOT play anything. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: A switch by keyboard
- **WHEN** a person flips the "Show full task titles" switch with Space on a hardware keyboard
- **THEN** no haptic plays

### Requirement: Floating surfaces
Every menu, popover, picker, suggestion list and sheet SHALL be drawn on the overlay surface: the popover fill, the strong edge, the popover radius and the third elevation. No screen SHALL draw a floating list with its own fill, edge, radius or shadow. Each elevation above the first SHALL be a close and a far shadow whose colour is a theme token, so it reads on the light and on the dark canvas. A row of a floating list (a menu item, a suggestion, a picker option) SHALL be 32 px tall with a fine pointer and keep at least its touch height on a coarse one; a shortcut hint SHALL not make a row taller than its neighbours, and the active option SHALL use the selected surface in every list. A non-modal panel anchored to a control SHALL follow the same placement rules as a popover (next to its trigger, flipped and shifted to stay inside the viewport and clear of the safe areas), close on a press outside it and its trigger but not on a press inside an overlay opened above it, and leave the focus where it is. These are interface rules only: nothing is stored, so they have no offline or convergence behaviour.

#### Scenario: A menu in dark mode
- **WHEN** a user opens a row's More menu in dark mode
- **THEN** the menu is drawn on the popover surface with the strong edge and a visible two-layer shadow, and its items are 32 px tall with a mouse

#### Scenario: A shortcut hint keeps the row height
- **WHEN** a menu shows "Complete" with the shortcut `c` and "Add to focus" without one
- **THEN** both rows are the same height

#### Scenario: A hand-made floating list
- **WHEN** the note search shows its suggestions
- **THEN** they are drawn on the overlay surface like any menu

#### Scenario: A press outside an anchored panel
- **WHEN** a non-modal anchored panel is open and the user presses on the page outside it and its trigger
- **THEN** the panel closes and the focus stays where it was

### Requirement: Scrollbars of floating lists
Floating surfaces, sheets, menus and listboxes SHALL scroll with a thin scrollbar in the theme's control edge, in light and dark, set with standard CSS properties only, so a platform that draws overlay scrollbars keeps them; under forced colours the system's scrollbar colours SHALL apply. The document's colour scheme SHALL follow the chosen theme, so native scrollbars and controls are dark under a dark theme chosen on a light system. These are interface rules only: nothing is stored, so they have no offline or convergence behaviour.

#### Scenario: Dark theme on a light system
- **WHEN** a user picks the dark theme on a system set to light and opens a long label list
- **THEN** the list's scrollbar is thin and dark-themed

#### Scenario: Forced colours
- **WHEN** forced colours are active and a long project list scrolls
- **THEN** the scrollbar uses the system's colours

### Requirement: No taglines or helper lines
A screen SHALL NOT print a tagline under its title, a footnote that explains how a value is worked out, an explanation paragraph above a control or a helper line on a card when the screen reads without it; a fact that matters is in the control it is about, in a confirmation's consequence or in Help. In particular:
- Trash's header has no lead line about the retention period; each deleted item keeps its "n days left".
- Updates' header has no lead line.
- All projects has no footnote under the table about how health is worked out.
- Statistics' tiles carry no helper line on Done ("including each day of a recurring task") or on an empty Tracked ("your own time entries"), and "Where does my time go?" has no "No time tracked" line when it falls back to completions: each bar's value then names its unit ("1 task"), and the accessible summary names completed tasks.
- The Share dialog keeps one consequence line under each link section ("A link adds whoever opens it. It works once and expires after the time you choose." and "Anyone with the link sees this project's open tasks without an account: no notes, labels or names."), and has no paragraph after the people list; Help stays at the dialog's foot.
- Updates' filters carry no visible "Project", "Person" or "Kind" label: each control names itself ("All shared projects", "Everyone", "All changes") and keeps its accessible name.
- A task with no comments reads "No comments yet." with no explanation.

Removing these lines changes no data, sync or offline behaviour.

#### Scenario: Trash
- **WHEN** the user opens the Trash with one deleted task and the default retention
- **THEN** the header reads "Trash" with Empty Trash and Help and no lead line, and the task's row still says how many days are left

#### Scenario: Statistics with nothing tracked
- **WHEN** the user opens Statistics for a week with one completed task and no tracked time
- **THEN** Done reads 1 with its change and no note, Tracked reads 0m with no note, and "Where does my time go?" shows the project's bar reading "1 task" and no line above it

#### Scenario: Share dialog
- **WHEN** an owner opens Share on a project
- **THEN** the dialog shows the email field, the people, "Invite with a link" and "Share with a public link", each with its one consequence line and its controls, and the Help link, and no other explanatory paragraph

### Requirement: Design guide in the workbench
The workbench SHALL have a Guide section, listed after the Introduction, that shows the design system, the interface guide, the patterns and the design decisions. Each Guide page SHALL render its Markdown page from `docs/`, so the text has one source. The patterns page SHALL say, for each recurring choice, which pattern to use, and SHALL show a live example drawn with the shared primitives. The decisions page SHALL list the design decisions taken for the app, newest first, each with its date and where it came from.

#### Scenario: Reading the patterns
- **WHEN** a contributor opens Guide → Patterns in the workbench
- **THEN** the page shows the text of `docs/design-patterns.md` and, under it, a live example of the settings rows and of the controls for a setting

#### Scenario: One source for the guide
- **WHEN** a contributor edits `docs/design-decisions.md` and reloads the workbench
- **THEN** Guide → Decisions shows the edited text, with no second copy to update

### Requirement: Design proposals before code
A change that adds a screen or a pattern, or changes a screen's layout, SHALL first show its design as stories under Proposals in the workbench, one story per alternative, drawn with the shared primitives and fixture data. A proposal story SHALL be checked by the accessibility gate and SHALL NOT have a visual baseline. The repository SHALL offer one command that photographs a change's proposal stories at 1280 and 390 px in light and dark.

#### Scenario: A proposal without the tag
- **WHEN** a contributor adds a story under `web/src/proposals/` whose meta lacks the `no-visual` tag
- **THEN** `npm test` fails and names the file

#### Scenario: Shots for review
- **WHEN** a contributor runs `make proposal-shots NAME=features-one-list`
- **THEN** a PNG for each story of that proposal at 1280 and 390 px, light and dark, is written under `shots/proposals/features-one-list/`

#### Scenario: Proposal with an unnamed control
- **WHEN** a proposal story renders an icon-only button without an accessible name
- **THEN** the accessibility gate fails and names the story

### Requirement: Published workbench
The workbench built from `main` SHALL be published as a static site, so the guide and the proposals can be read without a checkout. Publishing SHALL NOT change the app, the server or any release artifact.

#### Scenario: A guide edit reaches the site
- **WHEN** a pull request that changes `docs/design-patterns.md` merges into `main`
- **THEN** the published workbench shows the new text once the publish workflow has run

### Requirement: Layout names the start and end of the line
Layout in the web app SHALL be written with logical directions (start and end, inline) so one layout serves both directions: margins, padding, insets, text alignment, borders and corner radii. The design-system check SHALL fail on a physical left or right utility in the web app's screens, primitives and helpers, except a direction-neutral centring (`left-1/2` with its translate) and a box placed by screen coordinates whose line carries a `physical:` comment with the reason.

#### Scenario: A physical margin
- **WHEN** a change adds `className="ml-2"` to a screen
- **THEN** `make ui-lint` fails, naming the file, the line and the logical twin `ms-2`

#### Scenario: Pointer-placed box
- **WHEN** a drag ghost is placed with `fixed left-0 top-0` and a transform from the pointer, with `// physical: follows the pointer` above the line
- **THEN** the check passes

### Requirement: Right-to-left stories
The design workbench SHALL render a story right to left when its parameters ask for it or its language is written right to left, and left to right otherwise, never carrying one story's direction into the next. It SHALL include right-to-left stories of the core screens (the shell with a list, a task page, Today, a project with the docked panel, Week, the sidebar, a Settings page, a phone's Today and the row swipes), checked by the accessibility and visual gates like every story.

#### Scenario: Back to left to right
- **WHEN** the workbench shows a right-to-left story, then a left-to-right one
- **THEN** the second story's document `dir` is `ltr`

### Requirement: Focus on open never lands on a destructive control
An overlay (a dialog, a sheet, a popover) that opens without a field asking for focus SHALL focus its first control that is neither its Close button nor destructive (a danger button such as Clear), else the overlay itself. One a tap opened SHALL rest on the overlay itself, so no choice is marked before a finger picks one.

#### Scenario: The phone's date sheet
- **WHEN** the task page's Do row opens the date sheet on a phone for a task that has a date
- **THEN** focus is on the first choice (Today) when a key opened it and on the sheet itself when a tap did, never on Clear

### Requirement: Toasts stack
Toasts shown at once on the same side SHALL stack in one column, 8 px apart, the one shown last nearest the screen's edge and the earlier ones pushed away from it; two toasts SHALL never overlap.

#### Scenario: An Undo over a reminder
- **WHEN** a reminder toast is showing and a bulk action shows its Undo toast
- **THEN** the Undo toast sits at the bottom corner and the reminder moves up above it, both whole

### Requirement: A fact is never only in a control's tooltip
A tooltip does not open on a tap on a control. Whatever the tooltip of a control (a button, a link, a menu trigger), or of an element inside one, says beyond the control's name and its keyboard shortcut SHALL also be readable with a coarse pointer: inside what the control opens (a dialog, a popover, a menu or its sheet), or as text beside or under the control. The tooltip SHALL stay for a mouse and for keyboard focus, and the same words SHALL be used in both places. Showing the fact SHALL NOT add a tap target smaller than 44 px beside the control, and SHALL NOT change the height of a list row. This is presentation only: it reads the rows the screen already reads, writes no data, and behaves the same offline.

In particular:
- A label marked **duplicate** SHALL say what that means and what to do under **Merge into** in the label's menu.
- The details of a calendar event that can be deleted but not changed SHALL say why it cannot be changed.
- The menu of a projected occurrence of a series with more occurrences in the range than the view draws SHALL be headed by the note that says so, and the occurrence's accessible name SHALL include it.
- Without a fine pointer, the repeat editor SHALL say under **Skip** and **This occurrence only** what each does.
- The menu of an origin chip that is not a link SHALL be titled with the origin page's title when it has one.
- A reaction listed in a comment's reaction menu SHALL name who chose it.

#### Scenario: A duplicate label in the drawer
- **WHEN** two labels are named "Errand" and the user opens the menu of one of them in the phone's drawer
- **THEN** **Merge into** shows "Another label has this name. Merge them from the menu or the banner on the labels page." under its name

#### Scenario: An event of a calendar that only allows deleting
- **WHEN** the user taps an event that can be deleted but not changed
- **THEN** its details show "This calendar is read-only" above **Delete**

#### Scenario: A daily task in a long range
- **WHEN** a daily task has more than 31 occurrences in the range the view shows and the user long-presses one of them on a phone
- **THEN** the menu is headed "Showing the next 31 occurrences"

#### Scenario: Skip on a phone
- **WHEN** the user opens the repeat editor of a repeating task on a phone
- **THEN** a line under the buttons reads "⤼ Skip · Move to the next occurrence without completing", and a second one says what **This occurrence only** does

#### Scenario: Skip with a mouse
- **WHEN** the user rests the pointer on **Skip** on a computer
- **THEN** the tooltip says what it does with its shortcut, and no line is drawn under the buttons

#### Scenario: Who reacted
- **WHEN** Ana and the user chose the heart on a comment and the user opens the comment's **More actions** on a phone
- **THEN** **Heart** is ticked and shows "Ana, You" under its name

#### Scenario: Offline
- **WHEN** the device is offline
- **THEN** each of these shows the same words, from local data

### Requirement: Preview with realistic data
The repository SHALL offer one command that builds the app, starts it on a fresh data directory filled with the same account the screen checks use, prints the address and the sign-in, and keeps running until stopped, and one command that photographs any screen or overlay named in the layout check's screen list, or any path, at the requested widths and themes. Both SHALL need nothing but the Go and Node toolchains and Playwright with Chromium, and SHALL contact no outside host.

#### Scenario: Seeing the app
- **WHEN** a contributor runs `make preview`
- **THEN** the app answers on `http://127.0.0.1:8090` and signing in as the printed account shows projects, tasks in every state, comments and views

#### Scenario: Photographing a screen with its overlay
- **WHEN** a contributor runs `make shots SCREENS=inbox:task-detail` while the preview runs
- **THEN** four images of the Inbox with the task panel open are written, at 1280 and 390 px in light and dark

#### Scenario: Unknown screen
- **WHEN** a contributor asks for a screen name the layout check does not have
- **THEN** the command fails naming the screen and how to list the names

#### Scenario: No preview running
- **WHEN** a contributor runs `make shots` without a preview
- **THEN** the command fails saying to start `make preview` first
