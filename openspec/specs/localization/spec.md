# localization Specification

## Purpose
Lets each user read and operate the web app in their own language: the interface language preference and how it syncs, the shipped languages and their catalogs, how text, dates, plurals and server errors follow the language, the Settings panel, and the checks that keep every string translated.

## Requirements

### Requirement: Interface language preference
Each user SHALL have an interface language preference whose value is `system` or the code of a shipped language. It SHALL default to `system`, which means the first of the browser's preferred languages that is shipped, else English. A client SHALL treat an unknown or missing value as `system` and SHALL leave the stored value unchanged.

Chinese SHALL be resolved by script and region, not by the primary subtag alone. When Simplified Chinese is shipped, the tags `zh`, `zh-Hans`, `zh-CN` and `zh-SG`, and a `zh` tag whose script is `Hans`, SHALL resolve to `zh`. When Traditional Chinese is shipped, the tags `zh-Hant`, `zh-TW`, `zh-HK` and `zh-MO`, and a `zh` tag whose script is `Hant`, SHALL resolve to `zh-TW`. A `zh` tag of any other region SHALL NOT resolve to either. The browser's list SHALL be walked in order. A stored preference `zh` means Simplified Chinese and a stored preference `zh-TW` means Traditional Chinese on every device. Dates and numbers SHALL use the browser's own tag when that tag itself resolves to the active Chinese language, and SHALL use the bare language code otherwise.

The preference SHALL be written as an operation on the user's personal data. It SHALL be editable offline and take effect at once on the editing device, SHALL converge by last-writer-wins, and SHALL be part of the JSON export like the date and time preferences.

#### Scenario: New account on a German browser
- **WHEN** a user whose browser prefers `de-CH` opens the app without ever choosing a language
- **THEN** the interface is shown in German

#### Scenario: Browser language not shipped
- **WHEN** the browser prefers only Japanese
- **THEN** the interface is shown in English and no error is shown

#### Scenario: Unknown value from a newer client
- **WHEN** a device receives a language code it does not ship
- **THEN** it behaves as `system` and keeps the stored value unchanged

#### Scenario: Simplified Chinese browser
- **WHEN** a user whose browser prefers `zh-CN` opens the app without ever choosing a language, and Simplified Chinese is shipped
- **THEN** the interface is Simplified Chinese and dates and numbers use the `zh-CN` locale

#### Scenario: Traditional Chinese browser
- **WHEN** the browser prefers `zh-TW` and Traditional Chinese is shipped
- **THEN** the interface is Traditional Chinese and dates and numbers use the `zh-TW` locale

#### Scenario: Hong Kong browser
- **WHEN** the browser prefers `zh-HK` and Traditional Chinese is shipped
- **THEN** the interface is Traditional Chinese and dates and numbers use the `zh-HK` locale

#### Scenario: Unknown Chinese region
- **WHEN** the browser prefers only `zh-MY`
- **THEN** the interface is shown in English and no error is shown

#### Scenario: Traditional tag ahead of a simplified tag
- **WHEN** the browser prefers `zh-TW` and then `zh-CN`, both are shipped, and the account has not chosen a language
- **THEN** the interface is Traditional Chinese

#### Scenario: Chosen Chinese on an English browser
- **WHEN** the user has chosen Simplified Chinese and the browser prefers `en-US`
- **THEN** dates and numbers use the `zh` locale

#### Scenario: Older client receives Chinese
- **WHEN** a device running a release without Simplified Chinese receives `language: "zh"` from another device
- **THEN** it behaves as `system` and keeps the stored value, and the newer device stays in Simplified Chinese

#### Scenario: Older client receives Traditional Chinese
- **WHEN** a device running a release without Traditional Chinese receives `language: "zh-TW"` from another device
- **THEN** it behaves as `system` and keeps the stored value, and the newer device stays in Traditional Chinese

#### Scenario: Chosen offline
- **WHEN** the installed app is offline and the user picks 简体中文
- **THEN** the interface switches to Simplified Chinese immediately and the change reaches the other devices on the next sync, converging by last-writer-wins

#### Scenario: Chosen offline in Traditional Chinese
- **WHEN** the installed app is offline and the user picks 繁體中文（台灣）
- **THEN** the interface switches to Traditional Chinese immediately and the change reaches the other devices on the next sync, converging by last-writer-wins

### Requirement: Language is personal, synced and offline
The preference SHALL be written as an operation on the user's personal data, so it applies on every device of that user and never on another user's, SHALL be editable offline and take effect at once on the editing device, SHALL converge by last-writer-wins, and SHALL be part of the JSON export like the date and time preferences.

#### Scenario: Change on one device
- **WHEN** the user sets the language to French on a laptop and a phone later syncs
- **THEN** the phone's interface switches to French without a reload

#### Scenario: Change offline
- **WHEN** the installed app is offline and the user picks Italian
- **THEN** the interface switches to Italian immediately and the change reaches the other devices on the next sync

#### Scenario: Concurrent edits
- **WHEN** device A picks German and device B picks Spanish, both offline, and both sync
- **THEN** every device ends with the value written with the greater timestamp

#### Scenario: Not shared with project members
- **WHEN** a user who shares a project picks Portuguese
- **THEN** the other member's devices keep their own language

### Requirement: Interface text follows the language
Every text the client renders SHALL come from the active language: views, menus, dialogs, Settings, toasts, the shortcut overlay, placeholders, tooltips, screen-reader labels and names, relative date words, and the wording of activity and history entries. A message missing from the active catalog SHALL be shown in English. User-written content (titles, notes, comments, names) is never translated.

#### Scenario: Task list in German
- **WHEN** the language is German and the user opens Today with an overdue task
- **THEN** the headings, the row's due label, the quick-add placeholder and the row menu are in German, and the task's title is as written

#### Scenario: Assistive technology
- **WHEN** a screen reader user in French moves over an icon-only button
- **THEN** its accessible name is announced in French

#### Scenario: Missing message
- **WHEN** a message has no entry in the active catalog
- **THEN** the English text is shown in its place and the rest of the screen stays translated

### Requirement: Catalogs load on demand and work offline
Only the catalog of the active language SHALL be loaded; English SHALL need no catalog. Catalogs SHALL be served by the user's own server. The service worker SHALL store a language's catalog on the device the first time the app loads it, checked against the app's file list like every file it installs, and SHALL install the catalogs of the languages the device already holds with every update, so a language the device has used switches offline. The service worker SHALL NOT download the catalog of a language the device has never used. When a catalog cannot be loaded, the interface SHALL keep its current language and say so where the language is chosen. No operation is written, so sync and convergence are unaffected.

#### Scenario: English costs nothing
- **WHEN** the language is English or resolves to English
- **THEN** no catalog is downloaded

#### Scenario: Only the device's language at first install
- **WHEN** a phone set to German opens the app for the first time
- **THEN** the German catalog is downloaded and stored, and no other language's catalog is downloaded

#### Scenario: Switch offline in the installed app
- **WHEN** the installed app has shown Spanish once, the user switched back to English, and later, offline, switches to Spanish
- **THEN** Spanish is shown from the stored catalog

#### Scenario: Update keeps the language offline
- **WHEN** the installed app in German updates to a new version and is then opened offline
- **THEN** the interface is in German, from the new version's catalog installed with the update

#### Scenario: Catalog unavailable
- **WHEN** the device is offline and the user switches to a language whose catalog this device has never loaded, such as German
- **THEN** the interface stays in its current language, the Language panel explains that the catalog could not be loaded, and the preference is still saved and applied when the catalog loads later

### Requirement: Plural and number forms follow the language
Messages with a count SHALL use the active language's plural categories, and counts SHALL be written with the language's digit grouping. Dates follow `date-time-preferences`. Simplified Chinese SHALL use its only plural category, `other`, for every count.

#### Scenario: Singular and plural
- **WHEN** the language is German and a proposal has 1 change, then 2 changes
- **THEN** the texts read `1 Änderung` and `2 Änderungen`

#### Scenario: Grouped count
- **WHEN** the language is French and a search placeholder names 10000 tasks
- **THEN** the number is written as `10 000`

#### Scenario: Chinese has no singular
- **WHEN** the language is Simplified Chinese and a count is 1, then 2
- **THEN** both counts use the same wording, the `other` category, and a catalog entry that also contains a `one` branch fails the translation check

### Requirement: Document language
The document's `lang` attribute SHALL name the active language and its `dir` attribute SHALL name the language's writing direction (`rtl` for Arabic, `ltr` for every other shipped language) at first paint and whenever the language changes, offline included, so browsers, screen readers and spell checkers use the right rules and the layout mirrors. The direction SHALL follow the interface language, never the language of user-written text. For Simplified Chinese the language named SHALL be `zh`.

#### Scenario: Screen reader voice
- **WHEN** the language is Italian and the page loads
- **THEN** the root element's `lang` is `it` and its `dir` is `ltr` before the first screen is shown

#### Scenario: Change without reload
- **WHEN** the user switches from Italian to English
- **THEN** the root element's `lang` becomes `en` at once

#### Scenario: Simplified Chinese
- **WHEN** the user switches the language to Simplified Chinese
- **THEN** the root element's `lang` becomes `zh` at once and its `dir` stays `ltr`

#### Scenario: Arabic, then back
- **WHEN** the user switches the language to Arabic while offline, then to English
- **THEN** the root element's `lang` becomes `ar` and its `dir` `rtl` at once, then `en` and `ltr`

#### Scenario: Shared task page
- **WHEN** a guest whose browser prefers Arabic opens a shared task page
- **THEN** the page's `lang` is `ar` and its `dir` is `rtl`

### Requirement: Server errors translated by code
When the server answers with its error envelope, the client SHALL show a translated message for every error code it knows and the server's own message verbatim for a code it does not know. Server messages are English and are not changed by this capability.

#### Scenario: Known code
- **WHEN** the language is Spanish and sign-in fails with code `invalid_credentials`
- **THEN** the form shows the Spanish message for that code

#### Scenario: Unknown code
- **WHEN** a newer server answers with a code the client does not know
- **THEN** the client shows the server's message as received

### Requirement: Shipped languages and their catalogs
English, German, French, Spanish, Italian, Portuguese, Simplified Chinese (`zh`, shown as 简体中文), Dutch, Turkish (`tr`, shown as Türkçe) and Polish (`pl`, shown as Polski) SHALL be maintained in the repository and SHALL be complete in every release. A maintained language SHALL be offered in Settings only when its catalog is complete. A community language (see "Community languages") SHALL be offered when it meets that requirement's threshold. The Simplified Chinese catalog MAY be drafted by machine translation and SHALL be reviewed afterwards by a person who reads Simplified Chinese. Russian (`ru`, shown as Русский) SHALL be shipped as a community language; its catalog MAY be drafted by machine translation, SHALL be listed in the translation guide as a machine draft looking for a reviewer until a speaker has read it, and SHALL be reviewed by a person who reads Russian once one signs up. Japanese (`ja`, shown as 日本語) SHALL be shipped as a community language; its catalog MAY be drafted by machine translation at the maintainer's decision, SHALL be listed in the translation guide as a machine draft looking for a native reviewer until a person who reads Japanese has reviewed it, and SHALL stay a community language until then. Arabic (`ar`, shown as العربية) SHALL be shipped as a community language; its catalog MAY be drafted by machine translation, SHALL be listed in the translation guide as a machine draft looking for a reviewer until a speaker has read it, and SHALL be reviewed by a person who reads Arabic once one signs up. The other shipped catalogs, maintained or community, SHALL be written and reviewed by people; machine translation SHALL NOT be used for them.

Simplified Chinese SHALL be complete on the web app, the service worker's notification texts, the browser extension, the Android shell, server emails, the weekly digest and notification-channel messages.

#### Scenario: Complete languages offered
- **WHEN** the user opens the Language panel
- **THEN** the ten maintained languages are listed, each in its own name, 简体中文 and `Nederlands` among them

#### Scenario: Work-in-progress catalog
- **WHEN** a catalog in the repository is incomplete
- **THEN** it is not offered in Settings and the release check reports its missing messages

#### Scenario: Simplified Chinese interface
- **WHEN** the user picks 简体中文 and opens Today with an overdue task
- **THEN** the headings, the row's due label, the quick-add placeholder and the row menu are in Simplified Chinese, the root element's `lang` is `zh`, and the task's title is as written

#### Scenario: Dutch interface
- **WHEN** the user picks `Nederlands` and opens Today with an overdue task
- **THEN** the headings, the row's due label, the quick-add placeholder and the row menu are in Dutch, the root element's `lang` is `nl`, and the task's title is as written

#### Scenario: Older client receives Dutch
- **WHEN** a device running a release without Dutch receives `language: "nl"` from another device
- **THEN** it behaves as `system` and keeps the stored value, and the newer device stays in Dutch

#### Scenario: Russian as a community language
- **WHEN** the user opens the Language panel
- **THEN** `Polski` is listed among the maintained languages, `Русский` after them with the community caption, and picking `Polski` shows Today's headings in Polish with the root element's `lang` set to `pl`

#### Scenario: Japanese as a community language
- **WHEN** the user picks 日本語 and opens Today with an overdue task
- **THEN** 日本語 is listed after the maintained languages with the community caption, the headings and the row menu are in Japanese, the root element's `lang` is `ja` and its `dir` stays `ltr`, dates read like 2026年11月4日, and the task's title is as written

#### Scenario: Japanese email
- **WHEN** a person whose app is in Japanese is sent a password reset
- **THEN** the email is in English until Japanese is a maintained language

#### Scenario: Arabic as a community language
- **WHEN** the user opens the Language panel
- **THEN** `العربية` is listed after the maintained languages with the community caption, and picking it shows Today's headings in Arabic with the root element's `lang` set to `ar` and its `dir` set to `rtl`

### Requirement: Translation checks
The project's checks SHALL fail when a new user-facing string in the web app is not routed through the message layer (naming the file and line, with an allow-list for proper nouns, codes and samples), when a shipped catalog misses a message or holds one no longer used, when a message is malformed, or when a translation's placeholders differ from the source. The untranslated-string check SHALL also catch a prop value that reads as a phrase without any two-letter word (such as a placeholder "e.g. 45m, 1h30") and text assembled in a template literal under an object key a view shows (such as a group's `note`).

#### Scenario: Untranslated string
- **WHEN** a change adds a button labelled with a bare literal
- **THEN** the check fails and names the file and line

#### Scenario: Missing translation
- **WHEN** a change adds a message without its German entry
- **THEN** the catalog check fails and names the message and the language

#### Scenario: Placeholder mismatch
- **WHEN** a French entry drops the `{name}` placeholder of its source message
- **THEN** the catalog check fails and names the entry

#### Scenario: Assembled group note
- **WHEN** a change builds a list group's note as `${n} done`
- **THEN** the check fails and names the file and line

### Requirement: Language panel in Settings
Settings → Preferences SHALL offer a Language panel with `System` (naming the language it resolves to) and every shipped language, each written in its own name. A choice SHALL apply at once, without a reload. The panel SHALL have a Help link.

#### Scenario: Pick a language
- **WHEN** the user picks `Deutsch`
- **THEN** the Settings page, the sidebar and open views are in German without a reload

#### Scenario: System option names its result
- **WHEN** the browser prefers Portuguese and the user opens the panel
- **THEN** the first option reads `System (Português)`

#### Scenario: System option on a Chinese browser
- **WHEN** the browser prefers `zh-CN` and the user opens the panel
- **THEN** the first option reads `System (简体中文)`

### Requirement: Help stays English, and says so
The in-app Help and its contextual sections SHALL keep the English guide. When the active language is not English, Help SHALL start with a short note in the active language that the guide is in English.

#### Scenario: Help in French
- **WHEN** the language is French and the user opens Help from a Settings panel
- **THEN** the panel opens on the English section with a French note at the top

### Requirement: Interface lookups do not depend on the language
Code that finds an element of the interface (to focus it, or to test where focus is) SHALL identify it by a stable attribute, never by translated text, so every command works the same in every shipped language.

#### Scenario: Vim insert in German
- **WHEN** the language is German, the Vim layer is on and the user presses `i` on a task
- **THEN** the task panel opens with the caret at the end of the title

#### Scenario: Logbook count in Spanish
- **WHEN** the language is Spanish and the Completed view shows a day with two completed tasks
- **THEN** the day's note reads "2 hechas"

### Requirement: Sentences built from facts

Text that the app composes from several facts, such as the day page briefing, SHALL be translatable in every shipped language without gluing words.

- **Whole messages:** each fact SHALL be one whole message, with its numbers as plural arguments.
- **Joining:** facts SHALL be joined by the reader's language's own list pattern (in English with the serial comma).
- **Sentence start:** a fact that starts a sentence SHALL be shown with its first letter in upper case.
- **Data stays as written:** task titles and people's names SHALL be inserted as values and never translated.
- **No gendered words about a title:** a message SHALL NOT need to agree in gender with a task title, because a title has no grammatical gender.

The composed text SHALL be complete in every shipped catalog. It SHALL change language with the interface, without a reload, and SHALL work offline like every message.

#### Scenario: Italian
- **WHEN** the interface language is Italian and the same three facts stand out
- **THEN** the briefing reads "Oggi contano tre cose. Renew the passport è in ritardo di 2 giorni, venerdì è già al completo e Mia ha risposto su Boiler.", with the title and the name as written

#### Scenario: A fact first
- **WHEN** the first fact of the sentence is today's load
- **THEN** the sentence starts "Today holds 9h of work…", with a capital, in English, and "Oggi hai 9h di lavoro…" in Italian

#### Scenario: Language switched
- **WHEN** the user switches the language in Settings while Today is open
- **THEN** the briefing is shown in the new language at once, with the same facts

### Requirement: Local refusal messages translated by known sentence

When an action fails with a local refusal, the client SHALL translate the source sentences a user can cause: project not found, parent project not found, task not found, parent task not found, not signed in, time entry not found, reminder time is required, and offset must be a whole number of minutes. A source sentence the catalogue does not know SHALL pass through verbatim, so a newer client on an older catalog remains usable.

#### Scenario: Known local refusal is translated

- **WHEN** a French user acts on a task whose project was deleted on another device and the client throws "project not found"
- **THEN** the toast reads "Ce projet n’est plus disponible." instead of the English sentence

#### Scenario: Unknown local refusal passes through

- **WHEN** the client throws a sentence absent from the catalogue
- **THEN** the toast shows that sentence unchanged

### Requirement: News entries stay English, and the page says so
What's new entries SHALL be the English text shipped with the version. The card's own chrome (its name, the version-notices switch, the disclosure, the empty line) SHALL follow the active language. When the active language is not English and there is at least one entry, the card SHALL start with a short note in the active language that the notes are in English.

#### Scenario: News in French
- **WHEN** the language is French and the user opens What's new on a client that has an entry
- **THEN** the note at the top of the card is French, the switch and the disclosure are French, and the entry body is the English text

#### Scenario: English has no note
- **WHEN** the language is English and the user opens What's new
- **THEN** no "these notes are in English" line is shown

### Requirement: Community languages
A catalog SHALL be offered as a community language when it is listed as such, is at least 90 % complete (translated messages over source messages) and names a maintainer in the translation guide. The Language panel SHALL list community languages after the maintained ones, each in its own name with the caption "Community translation, some text in English". A message missing from a community catalog SHALL be shown in English. Text outside the web app (emails, channel messages, the native shell, the browser extension, quick-add vocabulary) MAY be missing for a community language and SHALL then be in English. The translation check SHALL fail when a listed community catalog falls below 90 %.

#### Scenario: Community language offered
- **WHEN** a Polish catalog is 94 % complete, listed as community and has a maintainer
- **THEN** the Language panel lists `Polski` after the maintained languages with the community caption, and picking it shows Polish with the missing 6 % in English

#### Scenario: Below the threshold
- **WHEN** a change adds 400 source messages and the listed Polish catalog drops to 85 %
- **THEN** the translation check fails, naming the language and its coverage

#### Scenario: Community language without quick-add vocabulary
- **WHEN** the interface language is a community language with no bundled vocabulary and the user enters `Pay rent tomorrow`
- **THEN** English vocabulary is active, the task is due tomorrow, and no error is shown

#### Scenario: Email in a community language
- **WHEN** a person whose app is in a community language without email templates is sent the weekly digest
- **THEN** the digest is in English

### Requirement: Language scaffolding and status
The repository SHALL provide one command that scaffolds every file a new language needs on every surface (web catalog, service worker notification texts, browser extension, native shell, email templates, channel messages, quick-add vocabulary stub) without listing the language as shipped and without changing any existing language, and one read-only command that reports, per language and per surface, how many messages are translated and which are missing. Neither command SHALL need a network connection or a new dependency.

#### Scenario: Scaffold a language
- **WHEN** a contributor runs the scaffold command for `sv` "Svenska"
- **THEN** the files for every surface exist, Settings does not offer Swedish, `make check` passes, and the status report lists Swedish at 0 % on every surface

#### Scenario: Existing code refused
- **WHEN** a contributor runs the scaffold command for `de`
- **THEN** it stops with an error naming the existing catalog and changes no file

#### Scenario: Status report
- **WHEN** a contributor runs the status command
- **THEN** it prints each language's translated and total counts for the web app, notifications, extension, shell, emails, channel messages and vocabulary, with the first missing keys, and exits successfully

### Requirement: Server-written text follows the maintained languages
Every text the server or a native shell writes for a person (emails, the weekly digest, notification channel messages, the service worker's notification texts, the browser extension and the native shell's own strings) SHALL exist in every maintained language. A check SHALL fail when a maintained language is missing from any of these surfaces.

#### Scenario: Dutch digest
- **WHEN** a person whose app is in Dutch has the weekly digest on
- **THEN** the digest's subject and text are in Dutch, and task titles are as written

#### Scenario: Surface forgotten
- **WHEN** a change lists a language as maintained without its email templates
- **THEN** the check fails, naming the language and the missing templates

### Requirement: Catalan as a community language
Catalan (`ca`, shown as Català) SHALL be shipped as a community language. Its catalog MAY start as a machine draft, SHALL have been reviewed by a person who reads Catalan before it is listed, and SHALL name that reviewer in the translation guide. The tags `ca`, `ca-ES` and any other `ca` tag SHALL resolve to `ca`. Text outside the web app MAY be missing and SHALL then be English, as for every community language. The preference SHALL be written, synced and converged like any other language preference, and SHALL work offline once the catalog is cached.

#### Scenario: Catalan browser
- **WHEN** a user whose browser prefers `ca-ES` opens the app without ever choosing a language
- **THEN** the interface is Catalan, the root element's `lang` is `ca`, and dates and numbers use the `ca-ES` locale

#### Scenario: Catalan listed
- **WHEN** the user opens the Language panel
- **THEN** `Català` is listed after the maintained languages with the community caption

#### Scenario: Catalan interface
- **WHEN** the user picks Català and opens Today with an overdue task
- **THEN** the headings, the row's due label, the quick-add placeholder and the row menu are in Catalan, and the task's title is as written

#### Scenario: Older client receives Catalan
- **WHEN** a device running a release without Catalan receives `language: "ca"` from another device
- **THEN** it behaves as `system` and keeps the stored value, and the newer device stays in Catalan

#### Scenario: Email in Catalan
- **WHEN** a person whose app is in Catalan is sent the weekly digest
- **THEN** the digest is in English

### Requirement: Right-to-left layout
When the direction is `rtl`, the web app SHALL mirror its layout with one set of start/end rules: the sidebar, the phone drawer and the phone bar's menu at the right, rows, menus, the calendar, Settings and indentation starting from the right, the docked task panel on the left (the end side), popovers aligned to their trigger's start or end edge, and the safe-area insets applied to the edge they belong to. Targets SHALL keep their size (44 px on touch). At 375 px and beside the docked panel, rows SHALL fit without horizontal scrolling. Left to right the layout SHALL be unchanged. Time axes drawn from coordinates (the Timeline view, the review charts, the assistant's timeline and free-time strip, the notes and connections graphs) MAY stay left to right in an isolated box.

#### Scenario: Today in Arabic on a desktop
- **WHEN** the language is Arabic and the user opens Today at 1280 px
- **THEN** the sidebar is on the right, each row starts with its checkbox at the right and ends with its time at the left, and opening a task docks the panel on the left

#### Scenario: Phone
- **WHEN** the language is Arabic on a 375 px phone
- **THEN** the drawer slides in from the right, the bar's menu button is at the right, and no row scrolls sideways

#### Scenario: Left to right unchanged
- **WHEN** the language is German
- **THEN** every screen is laid out as before this change

### Requirement: Input follows the direction
When the direction is `rtl`, ← SHALL move towards the end of the line and → towards its start wherever the arrows move along a line: list details and folding, board columns, tabs, segmented controls and pickers, the date picker and the calendar views (a day towards the end is the next day), and the resizers. ↑, ↓, Home and End SHALL be unchanged. Swipes and drags SHALL mirror: on a phone row, a swipe towards the end (to the left) completes and a swipe towards the start schedules or edits the title; the edge swipe starts at the right edge and moves left; a dragged row's depth grows towards the end. Inside a box kept left to right, the arrows SHALL keep their left-to-right meaning. A shortcut SHALL NOT fire while an input method is composing.

#### Scenario: Show details
- **WHEN** the language is Arabic, a task row is selected and the user presses ←
- **THEN** the row's details open, as → does left to right

#### Scenario: Next day in the calendar
- **WHEN** the language is Arabic, a task is selected in Week and the user presses ←
- **THEN** the task moves one day later

#### Scenario: Back on a phone
- **WHEN** the language is Arabic, a task page is open on a phone and the user swipes from the right edge to the left
- **THEN** the page follows the finger and goes back

#### Scenario: Composing
- **WHEN** the user composes Arabic text with an input method and presses an arrow
- **THEN** no shortcut runs

### Requirement: Directional icons mirror
When the direction is `rtl`, icons that point along the line (back, forward and disclosure chevrons and arrows, undo and redo, send, list icons, the panel icons) SHALL be mirrored, and a disclosure chevron SHALL still point down when open. Icons that do not point along the line (a check, a clock, the logo) SHALL NOT be mirrored.

#### Scenario: Back and disclosure
- **WHEN** the language is Arabic and a task page and a folded group are shown
- **THEN** Back points to the right, the folded group's chevron points to the left, and the open group's chevron points down

### Requirement: User text keeps its own direction
Text people wrote (titles, descriptions, notes, comments, names) SHALL take its direction from its own first letter in both layouts, so an English title in an Arabic row and an Arabic title in an English row read correctly and do not reorder the time, the checkbox or the menu around them. Code, keyboard keys and the English Help SHALL read left to right in an Arabic page.

#### Scenario: English title in Arabic
- **WHEN** the language is Arabic and a row's title is `Call Bob!`
- **THEN** the title reads `Call Bob!` with the exclamation mark at its right end, and the row's checkbox, time and menu keep their places

#### Scenario: Arabic title in English
- **WHEN** the language is English and a row's title is `اتصل بالبنك`
- **THEN** the title reads right to left and the row's layout is unchanged

### Requirement: Western digits in Arabic
In Arabic, numbers, counts, times and dates SHALL be written with Western digits (0-9), as the stored dates and times are, while month and weekday names and the date order follow the Arabic language and the existing date preferences; the week start SHALL stay the user's preference. Counts SHALL use Arabic's plural categories (`zero`, `one`, `two`, `few`, `many`, `other`) as the platform's plural rules give them, and the translation check SHALL refuse a category Arabic does not have.

#### Scenario: A count in Arabic
- **WHEN** the language is Arabic with the browser's region Egypt and a view names 12345 tasks
- **THEN** the number is written with Western digits (`12,345`), not `١٢٬٣٤٥`

#### Scenario: Two tasks
- **WHEN** the language is Arabic and a message counts 2 tasks
- **THEN** the catalog's `two` form is used
