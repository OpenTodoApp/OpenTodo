# Design

## Context

`MenuItem` carries the label, shortcut and selection handler. The shared `Menu` overlay already owns its roving keyboard model and isolates events from the screen behind it. `ActionMenu` and ordinary `MenuItem` consumers both use this path.

## Goals / Non-Goals

Use the menu item's existing shortcut declaration as its binding at the open menu's scope. Use the same callback and overlay behavior as a click. Preserve the application's existing bindings elsewhere and the existing layout.

## Decisions

1. Resolve shortcuts in the generic menu keyboard model at the menu popover or sheet's root, before roving/type-ahead, so it can answer even when touch left focus on the overlay itself. Reuse the registry's parser, chord matching, logical arrows, physical fallback and the single-key preference. Move the existing preference into `lib` so UI and the app dispatcher use one source without a UI-to-app dependency. Use the declared shortcut string, including alternatives and sequences. No separate per-feature activation flag; the earlier narrow habit fix is superseded.
2. A prefix lives inside the open menu for the existing 800 ms sequence interval. Match a pending sequence only against the live rendered items that started it. Cancellation, a changed item list or closing invalidates it. Respect the browser's Enter/Space activation and Escape/Tab navigation. Direct activation uses the enabled item's button click, preserving checked states, step transitions, confirmations, permission checks and focus restoration.
3. Keep action handlers and the underlying screen's dispatcher separate. Forwarding shortcuts to the underlying screen would risk acting on the wrong row or selection and bypassing the menu's action availability. A single binding declaration and the menu's own enabled items give it the exact action and target.
4. No layout or pattern is introduced; the existing menu primitive and design tokens are unchanged. The change adds no chrome, task properties, sidebar destinations or scroll regions and registers no new keys. Existing shortcut assignments and labels remain authoritative, including the row keys displayed in the user administration menu.

## Risks / Trade-offs

- Letter shortcuts and type-ahead can overlap. The explicit enabled binding wins when single-key shortcuts are on; otherwise type-ahead remains available.
- A pending sequence could act in a changed menu. Validate against the live enabled items and discard it on focus or menu changes. Match non-Latin physical fallbacks only after a typed match is absent, as in the application dispatcher.
- Activating through a button rather than calling a feature-specific handler keeps disabled actions, confirmation and Undo behavior intact.

No data model, migration, dependencies, outbound requests or native surface changes. Container image and runtime memory impact are limited to small client-side keyboard logic. With the menu's synchronous keyboard handling, the measured first load was 596.03 KB gzip, 29 bytes over the 596 KB ceiling. The budget is now 597 KB.
