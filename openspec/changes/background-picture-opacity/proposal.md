# Proposal

## Why

The background picture has a fixed veil, so a picture that is too strong competes with the tasks and one that is too faint does nothing. The owner asked for a way to set how much of the picture shows. This reverses the fixed strength of `background-picture` (2026-12-18), so the maintainer decides whether it merges.

## What Changes

- Under **Veil**, the Background picture row gets a **Strength** slider from 0 to 100 per cent, in steps of 5, with its value beside it. 30 per cent by default, which is the look the veil has today.
- The value is kept on this device, like the picture and the mode, and applies to every workspace that shows the Veil.
- **Header** does not change: its darkening stays fixed so its title keeps its contrast.
- The slider is shown only while Veil is chosen.

## Out of scope

- Strength for Header, and per-workspace strength.
- A new word for the control: it reuses the existing translated word "Strength" in every language, so no catalogue is left untranslated.
- Any new route, op, stored schema field or dependency.

## Capabilities

### Modified Capabilities

- `appearance-preferences`: modifies "Background picture per device" (the fixed strength becomes a device setting under Veil).

## Impact

- `web/src/lib/backgroundPicture.ts` (device-stored strength, clamped to 0–100, written on the root), `web/public/appearance.js` (the same value before the first paint), `web/src/index.css` (the veil's colour mix), `web/src/app/AppearanceSection.tsx` (the slider), `web/src/lib/settingsCopy.ts` (search keywords), tests, `docs/themes.md`, `docs/design-decisions.md`, a changelog fragment.
- No op, route, server schema, or dependency. The locale catalogue gets one new source reference only.
