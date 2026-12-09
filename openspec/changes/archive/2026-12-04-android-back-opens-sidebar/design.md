# Design

## D1: Which Back leaves the app

The issue proposes: first Back at the first screen opens the drawer, Back again leaves. Android's norm is that Back closes an open drawer. Three candidates:

1. **Back opens the drawer; Back with that drawer open leaves (chosen).** Two presses from the first screen to leave, always. The drawer is the app's top level, so leaving from it reads as "Back from the top"; it is what the issue asks for.
2. **Back opens the drawer; Back closes it; the next Back leaves.** Needs the page to remember that the drawer was just closed by Back, and the third press must leave although the screen looks exactly as it did before the first. Which press leaves is not visible, so it feels random.
3. **Back opens the drawer; Back closes it; Back opens it again.** A trap: the app could never be left with Back. Rejected.

Option 1 keeps the norm where the user opened the drawer themselves (menu button, edge swipe, a tab-bar swipe): that drawer has a history entry and Back closes it, after which the first-screen rule applies again (open, then leave). So no sequence of Backs loops: the presses descend history, then open the drawer at most once, then leave.

When the page declines with the drawer open it also closes the drawer, so the app comes back to its first screen, not to a drawer, when opened again.

## D2: How the shell asks the page

The web view's history decides Back today (`canGoBack`). Faking a history entry at the root from the page (so `canGoBack` is true) was rejected: the entry would be buried under every navigation from the first screen, Back from a second page would land on it and open the drawer instead of showing the first screen, and a mobile browser tab would get the same trap.

So the shell asks, only where it would leave: Android lists the capability `root-back` in the visible app and, on Back with nowhere to go back to and no sign-in bar shown, runs `!window.dispatchEvent(new CustomEvent('opentodo:root-back', { cancelable: true }))` through `evaluateJavascript`. The page cancels the event when it takes Back. A cancelable DOM event needs no new bridge method and is safe on any page: one with no listener answers `false`.

Never stuck: only the string `"true"` keeps the app; `"false"`, `null`, an error page and no answer within 500 ms (a hung renderer) send it to the background as before.

## D3: The page's rule

`onRootBack` (in `lib/shell.ts`) listens only in a shell listing the capability. The Shell's handler takes Back when the drawer is a closed phone overlay (below 768 px) and no modal dialog is open; it then opens the drawer with `useOverlay`'s `backToClose: false`, so the drawer pushes no marker entry. Anything else (the drawer open, a dialog, the sidebar a column on a tablet) declines. This touches neither the tab bar nor the edge watcher, so it composes with the bottom-tab swipe of #2216: that drawer is opened by `setSidebarOpen(true)` and keeps its entry.
