# themes Specification

## Purpose
Lets the whole interface take the colours, corners and type of a theme, the way code editors do: a documented, versioned theme file that sets the app's semantic tokens from a few seeds, applied before the first paint, chosen separately for light and dark, synced across the user's devices, and checked for readable contrast.

## Requirements

### Requirement: Theme document format
A theme SHALL be a JSON document carrying a format version (an integer, 1 for this change), an id, a name, an author, a licence, an optional source given as text, a kind (`light` or `dark`), seeds (canvas, surface, text and accent, and optionally the success, warning, danger and info hues), and optionally explicit values for any token of the closed list of semantic tokens (surfaces, the four text tones, lines, accent steps, status steps, priorities p1 to p4 with their soft steps, the solid step of each of the 12 label hues, scrim, highlight and charts), a bar colour, a radius scale of five steps (0 to 20 px each) and a type choice (the bundled typeface, the system, serif or monospace stack, or a font installed on the device by name; and a list text size of 13, 14 or 15 px). A document MAY carry a top-level `$schema`, the address of the format's JSON Schema for editors, as text of at most 300 characters; it SHALL never be fetched by the app or the server. Colours SHALL be written as `#rrggbb` or as an OKLCH value inside the sRGB gamut, with transparency allowed only on the scrim. A document SHALL be at most 16 KB. The app SHALL refuse a document that breaks these rules, SHALL keep and ignore a token name it does not know, and SHALL never read a URL, a CSS expression or a font from another host out of a document; the source is shown as text and never fetched. The format SHALL be published as a JSON Schema with documentation of every key and token, and the app and the server SHALL accept and refuse exactly the same shared example documents.

#### Scenario: A valid document
- **WHEN** a document with format 1, kind `dark`, the four required seeds and no other values is read
- **THEN** it is accepted and every token of the list has a value after derivation

#### Scenario: A document that tries to carry CSS
- **WHEN** a document gives the canvas as `url(https://example.com/x.png)` or a token as `var(--ot-text)`
- **THEN** it is refused as invalid, nothing is applied and no request leaves the device

#### Scenario: Unknown token from a newer app
- **WHEN** a document carries a token `hue-amber` that this app does not know
- **THEN** the document is accepted, the token is ignored when applying, and it is still in the document when the document is exported or synced

#### Scenario: Too large
- **WHEN** a document is 17 KB
- **THEN** it is refused as too large in the app and on the server

#### Scenario: Shared examples
- **WHEN** a contributor makes the app accept an example that the server refuses
- **THEN** the shared example test fails naming the file and which side disagreed

#### Scenario: A schema address
- **WHEN** a document carries `"$schema": "https://raw.githubusercontent.com/OpenTodoApp/OpenTodo/main/docs/themes/opentodo-theme.schema.json"`
- **THEN** the app and the server accept it and neither requests the address; a `$schema` that is a number is refused by both

### Requirement: Format versions and migration
The app SHALL migrate a document of an older known format to the current one before using it, without changing the stored document. A document of a newer format than the app knows, or one that fails validation, SHALL NOT be applied: the side it was chosen for SHALL show its default theme, the app SHALL write no op, the stored choice and document SHALL stay as they are, and Settings SHALL say that the theme was made with a newer version of OpenTodo or is invalid.

#### Scenario: Newer format on an older app
- **WHEN** an app that knows format 1 receives a chosen theme of format 2
- **THEN** it shows the default theme for that side, writes nothing, and after updating the app the chosen theme applies

### Requirement: Missing tokens are derived from the seeds
Every token a theme does not set SHALL be derived on the device from the theme's seeds, keeping each seed's hue and moving only lightness (and chroma, to stay displayable) until every contrast pair the design system measures passes for the theme's kind. The accent SHALL keep at least the distance from the theme's danger and priority-1 colours that the custom accent keeps. A theme made only of seeds SHALL therefore always be complete and pass every pair, including tokens added to the app after the theme was written. Explicit values SHALL never be moved by the derivation. The derivation SHALL be deterministic, so every device shows the same colours for the same document and app version, and SHALL be pinned by test vectors, among them that OpenTodo's own seeds reproduce the default tokens.

#### Scenario: Four seeds
- **WHEN** a theme gives only a light canvas, a white surface, a dark text and a pale yellow accent
- **THEN** the muted and faint tones, borders, raised and sunken surfaces, accent steps, status, priorities and the 12 label hues all exist and pass their contrast pairs, and the accent keeps its yellow hue at a lightness that reaches them

#### Scenario: A token added later
- **WHEN** a new version of the app adds a token and a user's theme was written before it
- **THEN** the token is derived from that theme's seeds and passes its pairs, with no change to the stored theme

#### Scenario: Explicit value kept
- **WHEN** a theme sets `muted` explicitly to a value that reaches only 4.1:1 on its surface
- **THEN** the value is used as written and the contrast checker reports that pair

### Requirement: Applying a theme without a flash
The app SHALL apply the active theme's tokens, radius scale and type to the whole interface at once and without a reload when the choice, the mode or the operating system's colour scheme changes. A device SHALL remember the resolved active themes and SHALL apply the right one before the first frame is drawn, so the app never briefly shows another theme on start; it SHALL never derive a theme before the first frame and SHALL ignore a remembered theme that is malformed. When the synced choice or the theme itself differs from what was remembered, the app SHALL switch as soon as it reads it. Remembering SHALL NOT write an op. Under the high-contrast presentation, the theme's colours SHALL NOT apply; its radius and type SHALL still apply.

#### Scenario: Reopen with Nord
- **WHEN** a user whose dark theme is a dark palette reopens the installed app in dark mode
- **THEN** the first frame is drawn in that palette's canvas and text, not in OpenTodo Dark

#### Scenario: High contrast wins
- **WHEN** a non-default theme is active and the user turns high contrast on
- **THEN** the canvas is pure white or black with black or white text exactly as with OpenTodo's themes, and turning it off brings the theme back at once

#### Scenario: Malformed cache
- **WHEN** the remembered theme on the device has been edited by hand into an invalid value
- **THEN** the first frame shows the default theme and the app then applies the synced choice

### Requirement: Theme choice per light and dark side, synced
Each user SHALL have a theme choice for the light side and one for the dark side, empty by default, meaning OpenTodo Light and OpenTodo Dark. The light side's theme SHALL apply whenever the app is light and the dark side's whenever it is dark; with mode `system` the app SHALL switch between them when the operating system switches. A side SHALL accept only a theme of its kind. A choice naming an unknown, unavailable or invalid theme, or a theme of the other kind, SHALL read as that side's default without writing an op, and SHALL apply once the theme becomes available. Except on a device with its own colours (`appearance-preferences` "Own colours on one device"), the choices SHALL be written as operations on the user's personal data, editable offline with effect at once, converge per side by last writer wins, never apply to another user, and be part of the JSON export and import. Theme choices and theme documents are not user content and SHALL NOT be end-to-end encrypted; the documentation SHALL say so.

#### Scenario: Day and night palettes
- **WHEN** the mode is `system`, the light side is a light palette and the dark side a dark palette, and the operating system turns dark at sunset
- **THEN** the app switches from the light palette to the dark palette without a reload

#### Scenario: Offline and concurrent
- **WHEN** device A chooses one dark theme and device B another, both offline, and both sync
- **THEN** every device ends with the dark-side choice written with the greater timestamp, and a light-side choice made on either device in the meantime is kept

#### Scenario: Unavailable theme
- **WHEN** a device receives a dark-side choice naming a theme it does not have
- **THEN** it shows OpenTodo Dark, writes nothing, and keeps the stored choice

#### Scenario: Export and import
- **WHEN** a user with a light and a dark theme chosen downloads their JSON export and imports it into a new account
- **THEN** both choices are in the export and the new account shows the same themes

### Requirement: OpenTodo Light and OpenTodo Dark are themes
OpenTodo's default tokens SHALL also be published as two theme documents, OpenTodo Light and OpenTodo Dark, generated from the stylesheet and kept equal to it by a test. They SHALL be the first entries of each side's theme list and the default of each side. Choosing them SHALL look exactly as the app looks without a theme, with the user's accent theme or custom accent applied as before.

#### Scenario: Stale generated document
- **WHEN** a contributor changes the dark muted token in the stylesheet and does not regenerate the documents
- **THEN** the theme document test fails naming the token

#### Scenario: Nothing changes for current users
- **WHEN** a user who never opened the theme choice updates the app
- **THEN** every screen looks as before, with their accent, and no op is written

### Requirement: Accent themes apply to the OpenTodo themes
The accent preference (the eight accent themes and the custom accent) SHALL apply while an OpenTodo theme is active on the current side. While another theme is active, that theme's accent SHALL apply, and Settings SHALL show the accent choice as coming from the theme instead of offering the tiles for that side. The stored accent SHALL be kept and SHALL apply again when an OpenTodo theme is chosen.

#### Scenario: Teal and a palette
- **WHEN** a user with the Teal accent chooses a dark palette for the dark side and switches to dark mode
- **THEN** the app uses the palette's accent, the accent row says it comes from the theme, and switching back to OpenTodo Dark shows Teal again

### Requirement: Every theme in the repository passes the contrast gate
`make check` SHALL resolve every theme document shipped in the repository and measure every contrast pair the design system holds for its kind, failing with the theme, the pair, the measured and the required ratio. It SHALL also derive themes from a fixed sweep of seed sets covering light and dark canvases, the hue circle and pale and saturated accents, and require that each passes every pair. The app SHALL offer the same measurement for any theme document on the device, with results that agree with the gate on every shipped theme.

#### Scenario: A shipped theme fails
- **WHEN** a contributor sets a shipped theme's faint text so it reaches 4.2:1 on its canvas
- **THEN** `make check` fails naming the theme, `faint` on `canvas`, 4.2 and 4.5

#### Scenario: The derivation's guarantee
- **WHEN** a contributor changes a derivation step so a swept seed set's accent soft text falls below 4.5:1
- **THEN** `make check` fails naming the seed set, the pair and the ratio

### Requirement: System bars follow the theme
The browser and system bar colour SHALL be the active theme's bar colour when it gives one, and otherwise its canvas, light or dark, so an installed app's title bar matches the page (GitHub issue #3996), following the mode and the operating system live. Without a theme, OpenTodo's own look SHALL keep its accent bar in light mode and its canvas in dark mode. In a native shell that offers it, the phone's status and navigation bars SHALL take the same colour with icons that stay legible on it, from the first frame of the shell. The install splash screen and the instance's icons SHALL stay neutral.

#### Scenario: Phone in a dark palette
- **WHEN** the Android app shows a dark palette whose bar colour is its canvas
- **THEN** the status and navigation bars are that colour with light icons, and on the next launch the bars have it before the page is drawn

#### Scenario: Older shell
- **WHEN** a shell without the system bar capability runs a non-default theme
- **THEN** the page is themed and the shell's bars stay as they were

#### Scenario: A light theme without a bar colour
- **WHEN** the installed app runs a light theme whose document names no bar colour
- **THEN** the window's title bar has the theme's canvas, not its accent

### Requirement: Built-in theme catalogue
The app SHALL ship, beside OpenTodo Light and OpenTodo Dark, these built-in themes: Solarized Light and Solarized Dark, Gruvbox Light and Gruvbox Dark, Catppuccin Latte and Catppuccin Mocha, Rosé Pine Dawn and Rosé Pine, Tokyo Night Light and Tokyo Night, One Light and One Dark, Nord, and Dracula. Each SHALL be listed only on the side of its kind, set colours only (no font, text size or radius change), and keep a stable id across versions. A built-in theme SHALL be available offline once the app is installed. When the user chooses one theme of a light and dark family for one side and the other side is not that family, Settings SHALL offer to set the other side to its counterpart, writing that op only when the user accepts.

#### Scenario: Choose Nord
- **WHEN** the user in dark mode chooses Nord in the Dark list
- **THEN** the app takes Nord's canvas, text and accent at once, one op is written for the dark side, and the user's other devices switch after sync

#### Scenario: Offer the counterpart
- **WHEN** the mode is `system`, the user chooses Solarized Light for the light side, and the dark side is OpenTodo Dark
- **THEN** Settings offers "Also use Solarized Dark at night", and accepting writes one op for the dark side while dismissing writes nothing

#### Scenario: Dark-only palettes
- **WHEN** the user opens the Light list
- **THEN** Nord and Dracula are not in it

#### Scenario: Offline after install
- **WHEN** the device is offline and the user opens Appearance and chooses Gruvbox Dark
- **THEN** it applies at once, and the choice syncs when the device is back online

### Requirement: Built-in themes are faithful and readable
Each built-in theme SHALL take its seeds and explicit tokens from its palette's published colours by a written mapping, and SHALL pass every contrast pair of the gate at WCAG AA. Where a published colour misses a pair, the theme SHALL use the nearest lightness of the same hue that passes, SHALL record the published value it replaced, and its details SHALL say that some colours were adapted for contrast. The 12 label hues SHALL stay distinguishable from each other in every built-in theme.

#### Scenario: An adapted comment colour
- **WHEN** a palette's comment colour reaches only 3.6:1 on its background and is used as the faint tone
- **THEN** the built-in theme's faint tone has the same hue at a lightness that reaches 4.5:1, the document records the published value, and the details mention the adaptation

#### Scenario: A built-in fails in CI
- **WHEN** a contributor edits a built-in so a label chip's text reaches 4.3:1
- **THEN** `make check` fails naming the theme, the pair and the ratio

#### Scenario: Label hues too close
- **WHEN** a contributor maps two label hues of a built-in to nearly the same colour
- **THEN** the catalogue test fails naming the theme and the two hues

### Requirement: Credits and licences of built-in palettes
Every built-in theme taken from another project SHALL be under a licence that allows its use and SHALL name its author, licence and project; the app SHALL show the author on the theme's card and, in the theme's details, the licence, the copyright line, the project's address as text and a line saying that OpenTodo is not affiliated with the project. The full licence notices SHALL ship with the app and be readable from the details without contacting any other host, and the documentation SHALL list the same credits. A palette whose licence or naming terms are unclear SHALL NOT be shipped.

#### Scenario: About a theme
- **WHEN** the user opens About this theme on the Catppuccin Mocha card
- **THEN** the dialog shows the author Catppuccin, the MIT licence, the copyright line, the project's address and the not-affiliated line, and its Licence link opens the notice served by the user's own server

#### Scenario: Missing credit
- **WHEN** a contributor adds a built-in document without a credits entry
- **THEN** the catalogue test fails naming the theme

### Requirement: The catalogue loads lazily
The built-in catalogue SHALL NOT be part of the app's first load. The active theme SHALL be applied from the device's remembered resolution; the catalogue SHALL be loaded when Settings › Appearance opens, or when the active built-in's remembered resolution is missing or out of date.

#### Scenario: First load unchanged
- **WHEN** the app is built with the catalogue
- **THEN** the bundle budget check shows the same first-load size as without it, and the catalogue is a separate chunk

#### Scenario: Stale resolution
- **WHEN** a new version changes a built-in's derivation and a user with that theme opens the app
- **THEN** the first frame uses the remembered colours, then the app loads the catalogue chunk, applies the new resolution and remembers it, without a reload

### Requirement: Custom themes are synced per user
A user SHALL be able to keep up to 20 custom themes, each a theme document of at most 16 KB, stored as operations on the user's personal data so they reach all of that user's devices and no other user's. A custom theme SHALL be choosable for the side of its kind like a built-in theme. Creating, saving and deleting a custom theme SHALL work offline with effect at once and sync later. A theme's document SHALL be one value: concurrent saves of the same theme SHALL converge on the save with the greater timestamp. The server SHALL refuse a theme value that is not a valid theme document or is larger than 16 KB. The device SHALL refuse to create a 21st theme; themes created concurrently offline beyond 20 SHALL all be kept. Deleting a theme that is chosen for a side SHALL set that side back to its default in the same change, and undoing the deletion SHALL restore both. Custom themes SHALL be part of the JSON export and import. Custom themes SHALL NOT be end-to-end encrypted, and the documentation and the editor on an encrypted account SHALL say so.

#### Scenario: Make on the laptop, use on the phone
- **WHEN** the user saves a custom dark theme on a laptop and chooses it for the dark side
- **THEN** the phone shows the theme in its list and applies it in dark mode after sync

#### Scenario: Concurrent saves
- **WHEN** device A and device B, both offline, save different colours for the same custom theme and both sync
- **THEN** both devices end with the document saved with the greater timestamp

#### Scenario: Oversized value refused
- **WHEN** a client sends a theme value of 20 KB or one whose canvas is `url(x)`
- **THEN** the server refuses the op as invalid and no device receives it

#### Scenario: The 21st theme
- **WHEN** a user with 20 custom themes opens Settings › Appearance
- **THEN** New theme, Customise, Duplicate and Import are unavailable with a message saying to delete one first

#### Scenario: Delete the chosen theme
- **WHEN** the user deletes the custom theme chosen for the dark side
- **THEN** the dark side shows OpenTodo Dark at once, Undo restores the theme and the choice, and the other devices follow after sync

#### Scenario: Another account
- **WHEN** the user exports their data and imports it into a new account
- **THEN** the custom themes and the choices that point at them come along and apply in the new account

### Requirement: Themes saved with contrast warnings
A custom theme whose resolved tokens fail contrast pairs SHALL still be savable and choosable. Its card SHALL show that it has low contrast and how many pairs fail, and choosing it SHALL apply it as written. The high-contrast presentation SHALL override it as it overrides every theme.

#### Scenario: Low-contrast theme chosen
- **WHEN** the user saves a theme with two failing pairs and chooses it
- **THEN** the theme applies, its card reads "Low contrast · 2", and turning on high contrast replaces its colours

### Requirement: Instance default theme
The owner SHALL be able to set the instance's default light theme and default dark theme, each OpenTodo's, a built-in or an instance theme of that kind, through `PUT /api/v1/settings/themes/default` (`{light, dark}`, each empty for OpenTodo's, `builtin:<id>` or `instance:<id>`). A member whose choice for a side is empty SHALL see the instance default for that side, and a member's own choice SHALL always win. Setting the default SHALL write nothing to any member's data, and changing it later SHALL reach every member who never chose a theme for that side. The route SHALL require the owner, SHALL be refused on the demo instance, and SHALL be recorded as `settings.changed` with the theme ids only. Errors: `unauthorized`, `forbidden`, `invalid_input` (an unknown id or a theme of the wrong kind).

#### Scenario: New member gets the house theme
- **WHEN** the owner sets the default dark theme to an instance theme and a member who never chose a theme opens the app in dark mode
- **THEN** the member sees the instance theme, Settings shows "Default (Server default: <name>)", and no op was written for the member

#### Scenario: The member's choice wins
- **WHEN** a member has chosen Nord for the dark side and the owner sets another default
- **THEN** the member keeps Nord

#### Scenario: Wrong kind refused
- **WHEN** the owner sets the default light theme to `builtin:nord`, a dark theme
- **THEN** the response is 400 `invalid_input` and the default is unchanged

#### Scenario: Member or anonymous caller
- **WHEN** a member or an anonymous request sets the default theme
- **THEN** the response is 403 `forbidden` for the member and 401 `unauthorized` for the anonymous request

#### Scenario: Demo instance
- **WHEN** a visitor of the public demo instance, as its owner, sets the default theme
- **THEN** the route is refused as on every demo-denied route and nothing changes

### Requirement: Instance themes
The owner SHALL be able to add, replace and remove up to 20 instance themes, each a valid theme document of at most 16 KB, through `PUT /api/v1/settings/themes/instance/{id}` (`new` to add) and `DELETE /api/v1/settings/themes/instance/{id}`, from a theme file or by offering a copy of one of the owner's custom themes. Every signed-in member SHALL be able to read the default and the instance themes through `GET /api/v1/themes/instance`, see the instance themes in their theme lists marked as coming from the server, choose them and customise a copy, and SHALL NOT be able to change or delete them. Removing an instance theme that is a default SHALL clear that default; members who chose it SHALL fall back to their side's default and keep their stored choice. The write routes SHALL require the owner, SHALL be refused on the demo instance and SHALL be recorded as `settings.changed` with the theme id only. Errors: `unauthorized`, `forbidden`, `invalid_input`, `too_large`, `limit_reached` (a 21st theme), `not_found`.

#### Scenario: Add a house theme
- **WHEN** the owner adds a valid dark theme file as an instance theme
- **THEN** every member sees it under "From this server" in their Dark list after their next sync wake, and can choose it

#### Scenario: Invalid or too large
- **WHEN** the owner uploads a document whose accent is `var(--x)`, or one of 17 KB
- **THEN** the response is 400 `invalid_input`, or 413 `too_large`, and the instance themes are unchanged

#### Scenario: The 21st instance theme
- **WHEN** the owner adds a theme while 20 instance themes exist
- **THEN** the response is 409 `limit_reached` and nothing is added

#### Scenario: Read by a member, refused anonymously
- **WHEN** a signed-in member reads `GET /api/v1/themes/instance` and an anonymous request does the same
- **THEN** the member receives the default and the instance themes, and the anonymous request receives 401 `unauthorized`

#### Scenario: Remove a chosen theme
- **WHEN** the owner removes an instance theme that a member chose for the light side
- **THEN** the member's app shows the light default at once after it learns of the change, and the member's stored choice is unchanged

#### Scenario: A member cannot change it
- **WHEN** a member sends `DELETE /api/v1/settings/themes/instance/{id}`
- **THEN** the response is 403 `forbidden` and the theme stays

### Requirement: Instance themes offline and in the first frame
A device SHALL remember the instance default and the instance themes it last read, SHALL use them offline and for the first frame, and SHALL refetch them when the server reports a newer version. A device that has never read them SHALL use OpenTodo's themes until it does. The sign-in, invitation and reset screens, the emails, the install splash and the instance's icons SHALL stay neutral whatever the instance default.

#### Scenario: Offline start with a house theme
- **WHEN** a member whose side follows the instance default starts the app offline
- **THEN** the first frame is in the instance default theme

#### Scenario: The owner changes the default
- **WHEN** the owner changes the default dark theme and a member's device next starts online
- **THEN** the device sees a newer version, refetches the instance themes and switches without a reload

#### Scenario: Sign-in screen
- **WHEN** someone opens the sign-in screen of an instance with a default theme
- **THEN** the screen uses OpenTodo's neutral look with the instance's name and logo

### Requirement: Task title weight
A theme document MAY carry a top-level `titleWeight` of 400, 500, 600 or 700: how heavy the title of a task is in every task row, on every card and in Today. Without the key, or with 400, titles SHALL keep the weight of list text. The app and the server SHALL refuse a document whose `titleWeight` is anything else, with the same code, and the shared example documents SHALL cover an accepted and a refused value. The weight SHALL be applied with the theme, before the first paint from the device's cache like the theme's other type values, SHALL stay applied under high contrast, and SHALL be written into the page only as one of those numbers. The key SHALL be in the format's JSON Schema and in a theme template, commented out with 400 while the theme does not set it. The format version SHALL stay 1: an app or server from before this key keeps and ignores it like any unknown top-level key. A theme's weight is part of its document, so it works offline and converges as the theme does.

#### Scenario: Semibold titles
- **WHEN** the chosen theme carries `"titleWeight": 600`
- **THEN** every task title in lists, on cards and in Today is semibold, and dates, projects and labels keep their weight

#### Scenario: No key
- **WHEN** the chosen theme has no `titleWeight`
- **THEN** titles look as they did before

#### Scenario: A value outside the list
- **WHEN** a document carries `"titleWeight": 650` or `"titleWeight": "bold"`
- **THEN** the app and the server refuse it as invalid and nothing is applied

#### Scenario: An older app
- **WHEN** an app from before this key receives a theme with `"titleWeight": 600`
- **THEN** it applies the theme with regular titles, and the key is still in the document when it exports or syncs it

#### Scenario: Offline and first paint
- **WHEN** the device is offline and the app is opened with a semibold theme chosen
- **THEN** titles are semibold in the first frame, and nothing is requested

### Requirement: Group header tint
A theme document MAY carry a top-level `groupTint`, a whole number from 5 to 50: the percentage of a project's or section's colour in the tint of its group header, mixed into the surface. It SHALL apply wherever the app draws that tint (project group and section headers in lists and on boards, a kept habit's card in Today) and SHALL leave task rows unchanged. Without the key, the tint SHALL look as it does without a theme. The app and the server SHALL refuse a document whose `groupTint` is anything else, with the same code, and the shared example documents SHALL cover an accepted and a refused value. The tint SHALL be applied with the theme's colours, before the first paint from the device's cache, SHALL not apply under high contrast, and SHALL be written into the page only as that number. The theme's contrast check SHALL measure the header's text on the theme's tint. The key SHALL be in the format's JSON Schema and in a theme template, commented out with the nearest whole percent to the default tint of the theme's side (7 light, 11 dark) while the theme does not set it. The format version SHALL stay 1: an app or server from before this key keeps and ignores it like any unknown top-level key. A theme's tint is part of its document, so it works offline and converges as the theme does.

#### Scenario: Stronger headers
- **WHEN** the chosen theme carries `"groupTint": 35` and All tasks is grouped by project
- **THEN** each project's header is 35 % of its colour on the surface, and the task rows look as before

#### Scenario: No key
- **WHEN** the chosen theme has no `groupTint`
- **THEN** group headers look as they did before

#### Scenario: A value outside the range
- **WHEN** a document carries `"groupTint": 80` or `"groupTint": 0.35`
- **THEN** the app and the server refuse it as invalid and nothing is applied

#### Scenario: High contrast
- **WHEN** high contrast is on with a theme that carries `"groupTint": 35`
- **THEN** group headers use the high-contrast colours, as without the key

#### Scenario: An older app
- **WHEN** an app from before this key receives a theme with `"groupTint": 35`
- **THEN** it applies the theme with the default header tint, and the key is still in the document when it exports or syncs it

### Requirement: Theme cards wrap
The theme cards of Settings › Appearance › Theme and the accent tiles SHALL wrap in rows, two a row below 640 px and three (accents four) from 640 px, and the page SHALL NOT scroll sideways inside itself or cut a card at its edge.

#### Scenario: Themes on a phone
- **WHEN** the Theme page opens at 390 px
- **THEN** the Light themes and the Dark themes each show their cards two a row, every card whole, with nothing to scroll sideways
