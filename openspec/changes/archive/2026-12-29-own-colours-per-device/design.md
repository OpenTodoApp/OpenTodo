# Design

## D1. One switch, one overlay
The device keeps `opentodo.deviceColours`: a JSON object with the five colour fields of the preferences row (`theme_mode`, `theme_accent`, `theme_accent_custom`, `theme_light`, `theme_dark`), or nothing while the switch is off. `web/src/lib/deviceColours.ts` lays it over the row before anything reads it, as `workspace-look` does with a workspace's themes, so theme loading, the cache for the first frame, the browser bar and the native shells need no change. An unreadable value reads as off; a field it does not hold, or a value the app does not know, reads as the default, as in the row.

## D2. One writer
`setAppearance` (mode and accent), `setCustomAccent` and the theme choice setters go through one function that writes to the device while the switch is on and as an op while it is off. Density stays an op.

## D3. The device wins over a workspace's look
A workspace's own themes follow the account, so on an e-ink tablet they would bring the colours back. The overlay is applied last.

## D4. Custom themes
A theme of one's own is still synced; only the choice is on the device. A chosen theme that is deleted reads as the side's default, as for a server theme that is gone, and comes back with Undo. **Add and use** from a theme link adds the theme with an op and sets the choice on the device; its Undo removes the theme, and the side then shows its default.

## D5. Kept at sign-out
The colours belong to the screen, like the text size: never synced, exported or cleared at sign-out. They hold no personal data, only names and ids of themes.

## D6. One switch rather than a scope per row
A "This device / All devices" choice on each of Mode, Theme and Accent would be three more controls for one need, and mixed states nobody could read back. Editing a list of devices in the account was rejected too: devices have no stable name here, and the choice is made while looking at the screen it is for.

## Interface budget
One switch row at the top of Colours, above the choices it covers, so none of them needs a mark of its own; the existing pattern for a setting that stays on a device; no new screen, pattern, shortcut or scroll region, so no workbench proposal. No dependency; under 1 KB of first-load JavaScript. No effect on image size or memory.
