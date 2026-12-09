## Why

Capturing from a launcher widget or shortcut currently brings the whole app to the foreground. A short capture should return the person to the app or launcher they were using.

## What Changes

Android opens its native Quick Add sheet in a translucent activity for launcher captures. The configured web app previews the line and saves it through the existing quick-add bridge. More options opens the full app.

## Capabilities

### Modified Capabilities

- `native-shells` gains Android quick capture over the current screen.

## Impact

Android widget and shortcut launch intents, the native sheet host, and the lifetime of the bridge engine while capturing. No new dependencies, permissions, server routes or mandatory settings.
