## Why

The iPhone had no Project widget, so a saved view could be put on the home screen only on Android (#3272; the maintainer asked for both before the release).

## What Changes

- On iOS 17 and later a **Project** widget (medium and large) shows one project’s open tasks, or a saved view’s, from the same publication as the Android widget, with the Today widget’s circles. Its settings (Edit Widget) list the projects, then the saved views; each widget keeps its own choice.
- A tap outside a task opens `opentodo://project/<id>` or `opentodo://view/<id>`, which the app opens at `/project/<id>` or `/views/<id>`.
- No task semantics in Swift: the web app decides the lists, their order and rows.
