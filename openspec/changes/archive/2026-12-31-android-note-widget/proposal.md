# Proposal

## Why

On Android the **Quick add** home-screen widget adds a task without opening the app, but there is no such way to start a note: the person has to open the app and go to the Notes page. People who write a note many times a day (a meeting note, the daily note, a quick thought) want the same one-tap capture from the home screen, and a note often starts from a template (#3703).

## What Changes

- A new Android home-screen widget, **New note** (`NoteWidget`): a button that opens the web app on the Notes page creating a new note and opening it for writing, as the palette's New note does. Each widget instance is configurable (`android:configure`, `reconfigurable`, 1×1 upward as the Quick add widget) with an optional note template: none (a blank note, the default), one of the user's note templates, or one of the library's built-in note templates. A template chosen in the widget is drawn under the widget's title; the widget's theme is chosen on the same screen as the Quick add widget's. The choice stays on the device only and is forgotten when the widget is removed or the person signs out.
- The web app publishes the note templates the picker may offer through `publishWidget` (`ShellWidgetData.noteTemplates`): the user's templates (standalone notes marked as templates, not in the Trash, by title) then the built-in note templates in the interface language; while an encrypted account is locked the user's templates carry no title (as workspaces and labels do), and the built-ins keep theirs.
- The web app's `/notes?new=1` address gains an optional `template=<id>` parameter (`builtin:<slug>` names a built-in note template): the note is created from that template exactly as **From template…** creates one (placeholders filled on the device, one batch with one Undo, offline, the template's project and labels or the person's scope for a viewer, syncing as any note) and opens with the caret in its text. An unknown, trashed or no-longer-a-template id falls back to a blank new note.

Out of scope: iOS (WidgetKit has no text input; its App Shortcut **New note** already exists), a note launcher shortcut (`ACTION_CREATE_SHORTCUT`, as the Quick add preset adds), an **Add** entry beside **Home screen widget** in Settings → Capture, and creating notes without opening the app. No `ROADMAP.md` item; extends the shipped Android widgets (`native-shells`) and the note templates (`note-templates`). Nothing is **BREAKING**: the new publication field and the address parameter are additive and optional.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: the Android New note widget and its configuration, the published note templates, and `template` on the `/notes?new=1` address.

## Impact

- Contract: `mobile/contract/schema/widgets.json` (`ShellWidgetNoteTemplate`, optional `noteTemplates` on `ShellWidgetData`), with the generated TypeScript, Kotlin and Swift files and the shared fixtures.
- Web: `web/src/lib/shellPublish.ts` (`shellNoteTemplates`, `publishToday`), `web/src/lib/noteTemplates.ts` (the template an address names), `web/src/app/notes/NotesPage.tsx` (the `template` parameter), with tests.
- Android: `NoteWidget`, `NoteConfigActivity`, `WidgetModel.kt`, `Prefs.kt`, `Widgets.kt` (`WidgetStore`), `AndroidManifest.xml`, `res/xml/widget_note.xml` and `res/xml-v31/widget_note.xml`, the widget icon, strings in every locale, and unit tests.
- Docs: `docs/android-app.md`, `docs/note-templates.md`, `mobile/README.md`; changelog `changelog.d/Added/android-note-widget.md`.
