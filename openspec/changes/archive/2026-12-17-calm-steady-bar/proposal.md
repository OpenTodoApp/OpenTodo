## Why

On a phone the round add button slid away and came back while a list scrolled, and the tab bar shrank with it. The maintainer saw it as the button flipping at random: the motion adds nothing and breaks the calm of the Calma screens.

## What Changes

- The phone's tab bar and its add button stay in place while the page scrolls, at full size, with no animation. The bar no longer minimises.
- The native frames follow, since the web app never reports the bar as minimised. The `chrome` event keeps its `minimised` field, always false, so the contract stays additive.

## Capabilities

### Modified Capabilities

- `app-shell`: "Phone navigation" drops the minimising on scroll; "Tab height on a touch screen" drops the minimised height.
- `native-surfaces`: "The native frame on Android phones" says the bar and the add button stay in place.

## Impact

`web/src/app/TabBar.tsx`, `Shell.tsx`, `useScrollDirection.ts`, the tab bar tests and the shell story that showed the bar minimised. No change to data, sync or the bridge schema.
