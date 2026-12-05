## Why

On iPhone in light mode the time and status icons were white on a near-white page (#2259). The web app handed the shell the accent as the bar colour, which asks for light icons, while the page draws its canvas under the status bar.

## What Changes

- A native shell is handed the canvas colour (the theme's canvas, or the default light or dark canvas) instead of the light-mode accent. The browser's `theme-color` keeps the accent.

## Capabilities

### Modified Capabilities
- `native-shells`: "System bars follow the app's theme" names the colour handed over.

## Impact

`web/src/lib/appearance.ts`, `web/src/ui/tokens/accents.ts` (`LIGHT_BAR`). No shell change: iOS and Android already apply what they are handed. On Android the light-mode status and navigation bars become the canvas instead of the accent.
