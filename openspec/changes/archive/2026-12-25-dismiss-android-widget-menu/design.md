## Context

The popover is drawn inside a transparent activity above the launcher. Android can animate that activity as a whole on the way back to the home screen.

## Decisions

Handle dismissal in the widget menu itself so all actions, outside taps and Back share the same behavior. Keep the menu anchored until it disappears. Preserve the existing private intent, refresh work and navigation. Changing the shared picker theme or device animation settings would also affect unrelated screens.

The system can ignore activity transition overrides when returning to another task. The menu hides its content before finishing or navigating. On hardware-accelerated Android 10 and later the last frame is submitted before the activity closes. On older or software-rendered windows the close is posted from the next draw. Refresh is queued immediately. A hidden menu ignores a second tap.

## Verification

Record the home screen with system animations enabled. Check the last visible menu frames and the resulting screen for each dismissal. Exercise a real widget click and verify the refresh request.

## Impact

No layout, data model, dependency, server, container or persistent memory changes.
