# Proposal

## Why

A user read the browser extension's default mode, **Capture screen**, as "take a screenshot", all the more because the extension also has **Add screenshot to OpenTodo**. The mode opens the server's capture screen, where the task is checked and saved: the name should say that.

## What Changes

- The mode is called **Review in OpenTodo** on the options page, in every language of the extension, in its store listings and in the docs.
- The popup's fallback button **Open capture screen** (shown when Quick save fails) takes the same name.
- Its help line no longer says "capture screen": "Save opens OpenTodo on your server, where you check the task and save it."
- Nothing else changes: same mode, same stored value (`capture`), so a saved choice keeps working. Extension 0.8.2.

Factory: OT-1567 (the user's feedback, forwarded by the maintainer, who chose the name in the chat of 30 December).

## Out of scope

- The capture screen itself (`/share`) keeps its name in the app and in the docs.
- The second half of the feedback (one popup instead of two) is Quick save, which exists.
- No ROADMAP.md item: a wording fix from user feedback.

## Capabilities

### Modified Capabilities

- `share-capture`: "Browser extension", "Quick save", "Parse preview in the popup" and "Extension privacy with a token" name the mode and the fallback button **Review in OpenTodo**.
