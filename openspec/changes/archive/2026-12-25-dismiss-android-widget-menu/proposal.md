## Why

After Refresh, the list widget menu can slide down the home screen. A menu attached to a button should disappear in place.

## What Changes

Dismiss the menu in place on an action, outside tap or Back. Keep the existing positioning, refresh behavior and navigation. This fixes the Android widget menu without adding a ROADMAP.md item.

## Capabilities

### Modified Capabilities

- `android-widget-menu` covers dismissal as well as opening at the button.

## Impact

Only the Android list widget menu changes. Widget data, server sync, app-wide motion and the transitions of other screens are outside the scope of this change.
