# A link that completes a task

## Why

GitHub issue #2991: some chores are best ticked where they happen, by tapping the phone on an NFC tag on the washing machine or the bin. On iPhone the **Complete a task** intent (app-intents-engine) already runs from a Shortcuts automation "When NFC tag is scanned". On Android a tag opens a link, and no link of the app completes a task: the widget's `/?complete=<id>` is applied only in the Android app's background run, never in the visible app, because any app can open an address.

## What Changes

- A task's own address with `complete`, `/task/<id>?complete`, opens the task's page in the signed-in app and asks **Complete task** with the task's title. **Complete** completes it as ticking its row does (a repeating task completes its current occurrence and moves on; Undo); **Cancel** writes nothing. The address loses `complete` at once, so a reload or Back does not ask again.
- A task this device does not have, or one in a project the user only views, gets the reason and Close alone; a task already done asks nothing.
- The user guide says how to write the link to a tag, and how to do the same on iPhone with the existing intent.

No new op field, no new route, no new environment variable: the link is read by the web app, which writes the completion through the local-first path.

## Out of scope

- Completing without the question (a per-task opt-in): the question is what keeps a link anyone can send from changing anything.
- A **Copy completion link** menu item: the task's Copy link plus `?complete` does it.
- Android app links for a self-hosted address: the Android app does not claim the server's `https` links, so a tag opens the browser the person is signed in to.
- A new iOS intent: **Complete a task** already takes the task as a parameter.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `web-app`: a task's address with `complete` asks to complete the task.
