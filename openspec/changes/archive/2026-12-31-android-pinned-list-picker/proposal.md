# Proposal

## Why

The pinned notification opens a platform radio list. It drops the app’s appearance, puts “None” above Today and makes projects and saved views with similar names difficult to distinguish.

## What Changes

Use the existing native list picker for the tile, notification and settings. Mark the current choice, group projects and views, and offer Unpin notification only when there is a pin. Keep explicit confirmation when a list menu suggests a choice.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells` — choose a pinned list with the same controls as the other Android pickers.

## Impact

Part of the `native-surfaces` roadmap work. Android presentation only. The notification itself, widget publication, web controls, permissions and device-local storage stay as they are.
