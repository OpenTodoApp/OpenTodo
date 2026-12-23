## Context

Projects (`project.icon`), sections and views already store a catalogue name or null. `ProjectMark` renders a `{color, icon}` pair as the icon in the theme's shade of the colour, falling back to the dot while the catalogue loads or for unknown names. The project menu's Appearance… (`appearanceItem`) takes a colour picker and an icon picker.

## Decisions

- D1 Data: `label.icon`, `kNullableString`, default null, not content (a catalogue name, never user text). Sync checks the kind only, so a newer catalogue stays additive; REST and the agent tools check `iconset.Valid` and accept null to clear. Offline: the change is a local op like a recolour; concurrent changes converge by last-writer-wins on the field.
- D2 Rendering: the sidebar row, the Labels page and the label header use the same marker as projects (`ProjectMark`), so the fallback and colouring stay one implementation.
- D3 Chips: the maintainer compared three alternatives in the workbench (`Proposals/label-icons`): A sidebar and page only, B the chips on rows too, C as B with icon-only chips on the phone. The maintainer chose B (2026-12-23); A and C were not chosen. The chip icon is 12 px (`Chips.tsx` "Icons in chips are 12 px") in the chip's text colour and decorative; the name stays visible and read.
- D4 Picker: the label menu's Appearance… gains the icon picker exactly as the project's, with the label's dot as "No icon".

## Impact and interface budget

No chrome, property, sidebar destination, scroll region or shortcut is added: the icon takes the dot's place, and on a chip it sits inside the existing label cell. No dependency; the icon catalogue is already lazy-loaded. No container size or memory change.
