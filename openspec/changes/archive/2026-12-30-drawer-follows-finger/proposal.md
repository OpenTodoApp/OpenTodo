# Proposal

## Why

In most Android apps with a side menu the menu is under the finger: it comes in as the finger moves, stays where the finger stops, and settles open or closed on release. In OpenTodo a swipe from the left edge opens the drawer only once it is complete, and an open drawer cannot be pushed away at all; only a tap beside it or Back closes it.

## What Changes

- In the Android app on a phone, a drag to the right pulls the closed drawer in, and a drag to the left pushes the open one out. The drawer and its scrim follow the finger. On release a flick decides by its direction, otherwise the side the drawer is closer to.
- The drag starts in a 48 px strip at the left, or anywhere on the page where nothing else uses a sideways move. Task rows, sideways scrollers, sliders and the field being edited keep their own drags.
- The system's left-edge gesture (`android-sidebar-edge-back`, #2734) moves the drawer the same way while it runs.
- On a phone in the Android app the page's own edge swipe (back from a page, else the menu) gives way to this. Back stays the button, the right edge and the header's Back.
- With reduced motion the drawer does not follow; it opens or closes on release.

No op field, route, setting, environment variable or dependency. The menu button, a tap beside the drawer and Back stay.

## Out of scope

- Browsers, the iPhone app and tablets: nothing changes there.

## Impact

`web/src/app/{drawerDrag.ts,Shell.tsx,rowSwipe.ts}`, `mobile/android/.../{DrawerPull.kt,MainActivity.kt,frame/Frame.kt,surfaces/list/*}`. Builds on `android-sidebar-edge-back` and `drawer-over-native`.
