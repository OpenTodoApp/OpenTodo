## Context

The Android app receives predictive Back and the web shell handles the first-screen bridge event introduced by #2540.

## Decisions

- Record the Android edge at gesture start and consume it on commit. Clear it on cancellation. Without a reported left edge, use ordinary Back.
- After blocking overlays have priority, a left-edge event toggles the phone drawer. An ordinary Back request only dismisses an open drawer. Ask the page before checking native or web route history.
- The drawer keeps its overlay history entry and removes it when dismissed. Handle a successful dismissal without taking another Back step. Keep the legacy first-screen event for older APKs. A page that declines or does not respond within 500 ms falls back to ordinary history or background.
- Keep the one-tap menu button and the drawer's existing focus, backdrop and scroll behavior. The native frame keeps its existing in-content navigation gesture. There is no change to layout or load limits and no persistent data is written.
