## Why

Projects, sections and saved views can carry an icon from the icon catalogue; labels have only a name and a colour. A user asked for label icons so a label can be recognised at a glance in the sidebar and on task rows. This completes an existing feature rather than adding a new one.

## What Changes

- A label MAY carry an icon from the icon catalogue, as an additive `icon` field on the label, changed as an ordinary label operation.
- The label menu's Appearance… offers the icon picker after the colour, with "No icon" first, as the project menu does.
- The sidebar, the Labels page and the label's page header show the icon in the label's colour in place of the colour dot.
- The label chips on task rows show the icon before the name (variant B, chosen by the maintainer in the workbench, see design).
- `/api/v1/labels`, `create_label` and `update_labels` accept `icon` (a catalogue name or null).
- A label without an icon looks exactly as today.

This refines **Labels** in `ROADMAP.md`. Icons on other entities, new icons in the catalogue, and the native screens' own label rendering beyond what they already read are out of scope.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `labels`: a label may carry an icon, shown in the sidebar, pages and chips.

## Impact

One additive nullable field on `label` in the op schema. No dependency, route, setting or environment variable. Older clients ignore the field and keep the dot.
