# Design

## D1. The widget mirrors the Quick add widget

`NoteWidget` is an `AppWidgetProvider` that draws the Quick add widget's two layouts (`widget_quick_add`, `widget_quick_add_compact`) with the note icon: the same size (target 2×1, resizable from 1×1), title and accent colours through `WidgetTheme.applyQuickAdd`, and tap on the whole surface. A tap opens `/notes?new=1` (nothing chosen) or `/notes?new=1&template=<encoded id>` through `WidgetStore.open`, exactly as the Quick add widget opens `/?add=`. Rejected: a separate layout file (identical except the icon, which `RemoteViews.setImageViewResource` sets) and a large widget showing a preview of the template (the body is not published and would repeat the template in account data).

## D2. The template list comes from the web app's publication

`publishToday` adds `noteTemplates` to the payload: the user's note templates (standalone notes with `template` true and not deleted, by title, at most 200) with `{id, title}`, then the built-in note templates of the library with `{id: "builtin:<slug>", title}` in the interface language. While an encrypted account is locked the user's templates carry only `id`; built-in titles are static and stay. The list is republished when the notes change, as the rest of the widget lists are. The shell reads no account data of its own; the config screen offers "Blank note" and every published template that has a title (so a locked encrypted account still offers the built-ins and a blank note). Rejected: a bridge query on demand (the widgets already read the one publication, and the config screen must work without the web app running).

## D3. The address carries the template

`/notes?new=1&template=<id>` is read where `/notes?new=1` already is (`NotesPage`): `builtin:<slug>` names a library template, anything else is the id of one of the user's notes, used only when it is still a template and not in the Trash. `lib/noteTemplates.ts` resolves the address to a `TemplateSource` (`widgetTemplate(id)`), and the page creates the note through the same `createFromTemplate` as **From template…** (placeholders on the device, one undoable batch, offline) and opens it with the caret in its body. A template that cannot be resolved falls back to the blank new note of `/notes?new=1`, so a widget whose template was deleted or unmarked still starts a note. No new bridge method and no new address family.

## D4. Android-only

WidgetKit has no text input, and the iPhone app already offers the **New note** App Shortcut (`apple-shortcuts`); the address parameter is shared, so an iOS surface can use it later.

## D5. Contract

`ShellWidgetNoteTemplate` (`id`, optional `title`) and `ShellWidgetData.noteTemplates` (array of them, at most 200) under `x-since` 6. A shell that does not know the field ignores it; the widget's config then offers only **Blank note**.
