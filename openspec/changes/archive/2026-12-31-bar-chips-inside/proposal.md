## Why

The add bar was approved as it looked in the prototype: the chips the line understood sat inside the bar, over the field. The built bar shows them under the bar, with an extra line that repeats the title the field already shows.

## What Changes

- In the add bar the chips sit inside the bar, on a row over the field.
- The bar no longer repeats the title under the chips. A list's quick add outside the bar and the phone sheet are unchanged.

## Impact

- web-app: "The add bar at the bottom".
- Code: `web/src/app/QuickAdd.tsx` (LinePreview), `web/src/index.css`.
