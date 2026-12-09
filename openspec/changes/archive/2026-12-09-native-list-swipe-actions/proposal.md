## Why

Android's native Today, Inbox, Upcoming, project and label lists handle only Complete and Schedule. Enabling Native screens currently makes a device's custom row gestures unavailable on those lists.

## What Changes

Show the hosted task list whenever the device uses custom swipe actions, including a disabled direction. Restore native lists when both directions return to their defaults.

## Capabilities

### Modified Capabilities

- `native-shells`: Honor the saved row gestures on routes that support both native and hosted lists.

## Impact

Android frame list selection and restoring the last list at launch.
