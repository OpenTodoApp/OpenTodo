# Design

## D1. The app answers with the `frame` event it already has

On `covered` with `drawer` the Android app gets its screen ready and then sends `frame` once more. That is the word the page waits for: it leaves its content out (`data-frame-drawer`, as in #4170) and lets the drawer in. No new field, no new capability. A page that does not wait for it takes the event as the repeat it is.

The page waits only for `platform: android` with `frame-drawer`. On iOS it leaves its content out at once, as before.

## D2. The drawer waits, but not for long

Until the answer comes the drawer stays out of view, for at most 150 ms. Then it opens over the page's own content. This is also what happens with an Android app that has #4170 but not this change.

## D3. The page is raised only once it is clear

The app asks the page whether its content is out and waits for that to be drawn before it moves the web view over its own screen. Closing is the same the other way round: the page draws its content again, then goes back under. If the page never gets there (400 ms opening, 1 s closing), the app shows the page as it is.

## D4. A picture where the page draws the screen

There the page cannot both leave its content out and show it. The app takes a full-size picture of the page with the bar before it answers and shows it behind the drawer. It is dropped when the drawer closes, when the window changes its width, when the page reloads and when the account is locked or signed out, and is never written to disk. After a dialog opened from the drawer, or just after a turn, there is no new picture: the page keeps its content behind the drawer.

## D5. The web view's background

It is clear only while the page lies over the app's screen. After that it gets the colour of the app's root view, which follows the theme, so a page that has not painted yet (a reload) is not white in a dark theme.

## Interface budget

No new control, text or setting.
