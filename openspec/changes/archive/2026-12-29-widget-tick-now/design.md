# Design

## D1. The intent runs in the app

`CompleteTaskIntent` is compiled into the app and the widget extension and adopts `LiveActivityIntent` (iOS 17), which makes iOS perform a widget button's intent in the app's process, launching it in the background when it is not running (WidgetKit, "Adding interactivity to widgets and Live Activities"). Its `perform` writes the tick as today (`WidgetPublication.complete`: the row is hidden, the completion queued in the App Group), then calls `CompleteTaskIntent.apply`, which the app sets at launch to `WidgetCompletions.applyNow`. In the extension `apply` stays empty, so if a system ever runs the intent there the tick behaves exactly as before.

Rejected: a request from the widget extension. The extension has no session (the web view's cookies live in the app) and the shell never writes task data; the web app completes the task as its own op (ios-widget-complete D1).

## D2. One run, awaited

`applyNow` takes the queue and starts the hidden run (`HiddenRun`) at `/?complete=…` under a UIKit background task, as opening the app does, and the intent awaits the run so iOS keeps the process alive for it, within the run's budget (30 s). When a run is already going, the ticks follow it (the existing `apply` chain). Several quick ticks: the first starts a run, the later ones are queued and go with the run that follows.

## D3. The rest is unchanged

The 30 minutes, pruning on publication, the queue's 50 ids and the background refresh stay as they are. A run that fails leaves the row hidden for 30 minutes, then the task shows again, as today.
