## Window and lifetime

An explicit pending intent or the app's shortcut trampoline opens a non-exported, translucent activity outside Recents. This is a regular activity above the current task. Android's draw-over-other-apps permission is unnecessary. The first unlocked preview reveals the backdrop, native sheet and editor together. Back and dismissal finish the activity.

Some launchers store the target component directly. The old component name is an alias of a small shortcut trampoline. It accepts explicit view intents with the previous local Quick Add path and preset parameters only. It constructs a fresh intent to the private panel and drops all caller-supplied extras.

The activity borrows the configured main app's connected bridge when available. Otherwise it starts the configured site's web app in a temporary WebView with normal WebView cookies, origin-scoped bridge injection and the same on-device shell assets as the main window. The activity destroys its temporary engine on exit. The bridge advertises surfaces for quick add and leaves screen-only capabilities to the main app.

## Authentication and editing

The existing signed-in web engine handles the quick-add preview and save. It owns authentication, encryption, parsing and writes through the operation log. The capture activity stores no draft or decryption key on disk. A locked account opens the main app for unlock. A sign-out clears the line. An unsupported server or a launch the panel cannot interpret goes to the ordinary full-app URL with its original parameters.

More options opens the full web sheet. A successful local acknowledgement (applied or queued) closes the panel without waiting for remote sync. Failed saves leave the line editable. An offline addition remains in the normal sync queue. The startup deadline applies only before the sheet has opened.

## Saved launcher defaults

The exported main activity and legacy shortcut alias forward validated Add task links to the same private panel as the widget. The panel asks the signed-in engine for a `quick-add-preset` draft before displaying the line. The engine resolves stable IDs, selects the workspace and supplies the words for the existing parser. Plain captures skip preparation.

On a server that reports this intent as unknown, the panel can select the same options a user would pick from an empty `quick-add` preview. Only the engine supplies the localized insertions. This works for destinations available in the active workspace. A missing option, a workspace switch that requires the newer engine, an unavailable preview or a denied request retains the original full-app fallback. No task is written until the person taps Add.
