# Design

## D1. The strength is the picture's share, in percent

The veil is a colour mix of the theme's canvas over the picture. Strength is the percentage of the picture that shows: the canvas share of the mix is `100% − strength`. At 30 per cent the mix is the same as before (70 per cent canvas), so nobody's look changes until they move the slider.

## D2. Stored on the device, read before the first paint

The value lives in `opentodo.backgroundPictureOpacity` on this device, the same place as the picture and its mode. `public/appearance.js` reads it before the first paint, as it reads the picture, and sets `--bg-picture-opacity` on `<html>`. `applyBackgroundPicture` writes the same variable after each change. A stored value that is not a number reads as 30; values outside 0–100 are clamped. Nothing is synced or sent.

## D3. Only the Veil uses it

Header keeps its fixed scrim (`rgb(0 0 0 / 0.12)` to `0.64`), because its title must stay readable. The slider is shown only when the mode is Veil.

## D4. Label and words

The control is labelled **Strength** using the existing translated key, rather than a new "Opacity" that would be untranslated in ten languages. The docs use the same word.

## Interface budget

The slider sits in the existing Background picture row, under the mode control, so the Appearance page gains no row, no scroll region and no shortcut. Chrome above the list is unchanged.

## Data model

None. A device-only key; no op, no schema field, no migration.

## Decision for the maintainer

This reverses the 2026-12-18 decision "Its strength is fixed: no opacity slider". The decision is recorded in `docs/design-decisions.md` in this change, dated 2026-12-29, so the maintainer can keep it or ask for it to be removed.
