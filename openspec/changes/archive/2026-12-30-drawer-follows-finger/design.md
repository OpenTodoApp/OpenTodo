# Design

## D1. The page draws, whoever has the finger reports it

The drawer is part of the web page. Three things can have the touch: the page, a native list or the frame's left strip over the page, and Android's own edge gesture, which takes a touch away half way. All of them move one drag in the page (`createDrawerDrag`). The app reports its touches with a cancellable event, `opentodo:drawer-drag` (`start`, `move`, `end`, `cancel`, in CSS px). The page cancels the event when it has the drawer in hand.

One move at a time is on its way to the page, and the latest one waits, so a slow page is never flooded.

Rejected: a channel message, because the drag also has to work with Native screens off, where there is no channel; a native drawer, for the reasons in `drawer-over-native`.

The drag is loaded after the first paint and only in an app that lists `drawer-drag`, so the web app's first load stays within its budget and a browser never fetches it. The mark is on the document at once, because the app asks for it when the page starts. Until the drag is there the page declines the app's reports and keeps its previous gestures; if the load fails the mark goes again.

## D2. Older apps and servers

The app lists the capability `drawer-drag`; without it the page changes nothing, neither its edge swipe nor the rows' 20 px edge. The page marks its document with `data-drawer-drag`; the app asks for the mark when a page starts and after every navigation, and without it keeps its 20 dp edge, Back and the menu. The wider strip exists only where both sides know the drag, so no mix has a strip nobody watches.

Back itself needs the same care. The left-edge and close-drawer events are unknown to an older page, which would have made Back leave at once there. So before the app leaves its first screen it still sends the original `root-back`, now with `leaving`. An older page ignores the mark and opens its menu as before. The current page goes to the start view, which keeps android-back-tab-start-over true. A page in between closes its menu on Back but does not know the mark: it would open and close its menu in turns and never let the app go. So the Back that closes the menu Back has just opened also leaves (`MenuBack`).

## D3. A drag handed over, ended or lost

When Android's edge gesture takes the touch, the page or the frame gets a cancel first and the gesture's start just after. Both wait 150 ms with the drawer where it is, and a start in that time goes on from there. A second finger, a dialog, a native sheet or another window width ends the drag where it began. A new document, a dead renderer or a sign-in page ends the app's side without a word to the page: a drag belongs to the document it started in.

A drawer let go is caught where it is seen, in either direction.

Before Android 16 the system tells an app about the edge gesture's progress only when its manifest opts in (`enableOnBackInvokedCallback`), which this app does not. The gesture then arrives as a plain Back, as it did before this change. Opting in changes every Back in the app, so it is left to a change of its own. Measured on an Android 14 emulator (1080 pixels wide, density 420): long swipes that start up to 70 device pixels beside the edge were Back and the drawer did not flash; from 78 on the drawer followed the finger.

## D4. What a drag may start on

From the 48 px strip a drag is always the drawer's. Elsewhere an element that uses sideways moves keeps them: `touch-action: none` or `pan-y`, a scroller that can still scroll that way, a slider, the focused field. A move that is more vertical than horizontal is a scroll.

## D5. Alternatives without dragging

The menu button opens the drawer; a tap beside it, Escape and Back close it (WCAG 2.2, 2.5.7).

## D6. Right to left

The drawer is on the right there. The page's own touches follow it; the app's reports start at the physical left, so the page refuses them, and the app, which asks at the page's start and after every navigation (Settings changes the language without a reload), takes no part. The left strip then does what it did before. A changed direction reaches the app with the next navigation, so on the Settings page itself the strip may do nothing until the person leaves it.

## D7. Security

The event carries a phase and up to three numbers. The app builds the script from an enum-like constant and finite numbers through `JSONObject`, lets the script itself compare `location.origin` with the configured server (the web view's address may already be the next page's), and reads back only `true` or not. No account data and no new method for the page: a page can refuse a drag, and nothing more. What a signed-out account may leave behind is as in `drawer-over-native`.
