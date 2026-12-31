# Proposal

## Why

`phone-drawer-native-behind` (#4170) keeps the native list behind the phone drawer. On the Android app three things are still missing (#3840):

- On a screen the page draws itself (Calendar, a board, Settings), nothing stands behind the drawer: the page leaves its content out there too.
- The tab bar and the add button go away while the drawer is open, on native lists as well, and come back after it.
- The page changes before the app has moved it over the list, so the first frames of the drawer can be lost or show the wrong screen.

The lists' last views and the page's pictures also outlive the account they belong to when the account changes in place.

## What Changes

- On a screen the page draws itself, a still picture of that screen stands behind the drawer in the Android app.
- The tab bar and the add button stay behind the drawer and its scrim.
- In the Android app the drawer waits, for at most 150 ms, until the app has its screen ready.
- A lock, a sign-out, another account and a reload drop the picture and the lists' last views. The shell and its channel start anew for another account.
- After the drawer closes, the web view has an opaque background again, in the theme's colour.

The contract does not change: `covered.drawer`, `frame-drawer` and the `frame` event are the ones that exist. iOS behaves as before.

## Impact

- Android: `Frame.kt`, `Snapshot.kt`, `ListSurface.kt`, `MainActivity.kt`
- Web: `ShellChannelHost.tsx`, `nativeFrame.ts`, `Shell.tsx`, `App.tsx`, `index.css`
- Specs: `native-surfaces`
