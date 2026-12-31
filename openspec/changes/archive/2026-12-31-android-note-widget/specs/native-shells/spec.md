# Spec Delta

## ADDED Requirements

### Requirement: New note widget on Android
The Android shell SHALL offer a **New note** home-screen widget: a button drawn with the Quick add widget's layout, size and theme, that a tap opens the web app on the Notes page creating a new note and opening it for writing, as the palette's New note does. Each widget instance SHALL be configurable from its settings with an optional template — none for a blank note, one of the user's note templates, or one of the library's built-in note templates — and with the widget's own theme, as the Quick add widget is. The setting SHALL read only the note templates published by the web app through `publishWidget` and stay on the device (never synced as an operation); it SHALL be forgotten when the widget is removed or the user signs out. With a template chosen the widget SHALL show its title under the widget's title while the publication gives one, and a tap SHALL open the web app at `/notes?new=1&template=<id>`, where `builtin:<slug>` names a built-in note template; with none chosen it SHALL open `/notes?new=1`.

#### Scenario: Write a note from the home screen
- **WHEN** the user adds a New note widget without choosing a template and taps it
- **THEN** OpenTodo opens on a new, empty standalone note with the caret in its text, offline too, and the note syncs as any other

#### Scenario: A template chosen for the widget
- **WHEN** the user configures a New note widget with the user template "Meeting" and taps it
- **THEN** the widget shows "Meeting" under its title and OpenTodo opens a new note made from that template, with its placeholders filled, its project and labels, and the caret in its text

#### Scenario: A built-in template
- **WHEN** the user configures a New note widget with the built-in "Daily" template and taps it
- **THEN** OpenTodo opens a new note made from the built-in template in the interface language, in the user's personal scope, and no request is made

#### Scenario: Template gone
- **WHEN** the template chosen for a widget is later moved to the Trash, or stops being a template, and the user taps the widget
- **THEN** OpenTodo opens a new, empty note instead, and the widget no longer shows the template's title after the next publication

#### Scenario: Locked encrypted account
- **WHEN** an encrypted account is locked
- **THEN** the widget shows no template title, the settings offer **Blank note** and the built-in templates but no user template, and tapping a widget with a user template still opens a note from it once the account is unlocked in the app

#### Scenario: Removed or signed out
- **WHEN** the user removes the widget, or signs out of the app
- **THEN** its template choice is forgotten on the device

### Requirement: Note templates in the widget publication
The web app SHALL publish through `publishWidget` the note templates the New note widget may choose (`ShellWidgetData.noteTemplates`): the user's standalone notes marked as templates and not in the Trash, by title, then the built-in note templates of the library with titles in the interface language, at most 200 entries in all. Each entry SHALL carry `id` — the note's id, or `builtin:<slug>` for a built-in — and its `title`. While an encrypted account is locked the user's templates SHALL carry their `id` without `title`; the built-in templates SHALL keep theirs. The list SHALL be republished when the notes change, as the widgets' lists are.

#### Scenario: User templates come first
- **WHEN** the user has the templates "Meeting" and "Retro" and the library's built-ins are available
- **THEN** the publication lists "Meeting", "Retro", then the built-ins with their translated titles, and the widget's settings list them in that order after Blank note

#### Scenario: A note stops being a template
- **WHEN** the user chooses Stop using as template on "Retro"
- **THEN** the next publication no longer lists it, and the widget's settings no longer offer it

#### Scenario: Locked
- **WHEN** the account is locked
- **THEN** the user's templates are published with ids only and no titles, and the built-ins keep their titles

### Requirement: Creating a note from a template through the address
The web app SHALL read the `template` parameter of `/notes?new=1` as the id of a user note template (or `builtin:<slug>` for a built-in) and SHALL create the note from that template exactly as **From template…** does: placeholders filled on the device, the template's title, text, project and labels (a viewer of its project gets the copy in the user's personal scope), a built-in in the user's personal scope, in one batch with one Undo, offline too, syncing as any new note, and SHALL open it with the caret in its first empty line. The address SHALL drop its parameters afterwards. An id that names no template (unknown, in the Trash, or no longer marked as a template) SHALL fall back to the blank new note of `/notes?new=1`.

#### Scenario: From the address
- **WHEN** the app opens `/notes?new=1&template=<the id of the template "Meeting">`
- **THEN** a note made from "Meeting" is created and opened, its placeholders filled, and the address becomes the note's page

#### Scenario: Unknown template
- **WHEN** the app opens `/notes?new=1&template=builtin:nothing`
- **THEN** a new, empty standalone note is created and opened, as `/notes?new=1` does

#### Scenario: Offline and Undo
- **WHEN** the device is offline and a note is made from `/notes?new=1&template=builtin:daily`, then Undo is chosen
- **THEN** the note is gone and nothing about it reaches the server on the next sync
