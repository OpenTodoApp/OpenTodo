# Design

## Context

Anchored popovers and menus go through `Popover` (`web/src/ui/overlay/Popover.tsx`), drawn with `.surface-overlay` and placed by `useAnchored` (Floating UI). Three things sit outside that path: the quick add line's calendar (in the page flow under the line), the token suggestions (absolutely positioned at the field's start) and a few hand-made lists. Menu rows, suggestion rows and Combobox options each set their own padding and active colour.

## Decisions

### D1 One floating surface, no new surface style

Every floating surface uses `.surface-overlay`: `bg-pop`, `border-strong`, `rounded-popover` and `shadow-3`. The note search suggestions, the editor's `/`, `@` and `[[` lists (`.slash-menu`, which spells the same values, since a component class cannot apply another) and the calendar's "+N more" list move onto it. Lists inside the surface keep a 4 px inset (`p-1`), so a 7 px row radius sits nearly concentric inside the 12 px corner.

Rejected: a sixth surface style (`surface-pop`, 10 px radius) for menus only. "Three surfaces" names the overlay as the one style for menus, popovers, tooltips and sheets; a second floating style would be one more thing to choose between for no visible gain. Rejected: lowering `--radius-popover` to 10 px for everything, which also reshapes dialogs and the phone's sheets.

### D2 Elevation in the theme's shadow ink

`--shadow-2` and `--shadow-3` become two layers each, a close one that draws the edge's contact and a far one for depth (`0 2px 6px near, 0 12px 32px -4px far` for the third). Their colours are theme tokens: `--ot-shadow-near` and `--ot-shadow-far`, a slate at 6 % and 14 % in light, black at 32 % and 48 % in dark, declared in the light, dark-media and dark-attribute blocks like every `--ot-*` token. The high-contrast presentation keeps them (the strong edge carries the surface there), and print drops shadows as before.

Rejected: a fourth `shadow-pop` token. The three-step scale is the contract (`shadow-1` flat, `shadow-2` small floating marks, `shadow-3` overlays); the fix is that the steps read in dark, not that there is another step.

### D3 One compact row

`.pop-option` is a floating list's row: `min-h-8` (32 px), `px-2 py-1.5`, `gap-2`, `rounded-control`, body text, and `min-h-11` on a coarse pointer. Token suggestions, ticked suggestions and the editor's lists use it. Combobox rows of a windowed list (more than 200 options) have a fixed height, so a windowed list with a second line anywhere (a path, a secondary text) uses 44 px rows. `MenuItem` keeps its own markup (a description line, a check, a marker) with the same metrics: `px-2 py-1.5` with a mouse, `py-2` on touch as before; its shortcut hint gets a negative margin so a hint never makes one row taller than its neighbours. Combobox options become 32 px with a mouse (44 px on touch, unchanged). The active option is `bg-selected` in every list (it was `bg-sunken`/`bg-raised` in some and `bg-accent-soft` in the editor), the same colour as a focused menu item.

Narrower menus: Reschedule `sm:w-44` (was 56), a row's Priority `sm:w-40` (was the default 56).

Rejected: 28 px rows. Body text needs 20 px of line height plus room for the focus ring; 32 px is the smallest row that keeps both, and matches the small button.

### D4 Floating next to the control

`FloatingPanel` (`web/src/ui/overlay/FloatingPanel.tsx`) is a non-modal anchored panel: the overlay surface, `useAnchored` with the Popover's placement rules (gap 4, 8 px plus the safe areas from the edges, flip, shift, fit, logical start and end), closed by a press or a focus outside it, its trigger and an optional scope around the trigger, and not by a press inside an overlay opened above it (`isAbove`); Escape inside it closes it and returns the focus (to the trigger, or a given element). Closing on focus-out keeps a panel drawn in place from covering the control Tab moves to (WCAG 2.4.11). It renders where it is written rather than in a portal, so Tab reaches its controls right after the trigger, and it moves no focus. A list's quick add draws its calendar in it, `bottom-end` under the calendar button, 23 rem wide, with the quick add form as its scope, so a press in the field or a Tab between the line's buttons keeps it open. The quick dates sit in a two-column grid and the times in a four-column grid (the four times, then No time of day and the time field, two cells each), so a longer translation wraps inside its cell. Escape and the button close it, and Escape inside it returns the focus to the field; a pick keeps it open with the picked day shown, as before.

The token suggestions remember the button that opened them (`openAt(end, from)`), unless the button has no box (the field buttons are hidden below 640 px), where the list stays under the field, and the caret it left. While the list is for the token at that caret, it is placed `bottom-end` under the button with `position: fixed`, 15 rem wide; once the token changes, the field blurs or the list closes, it goes back under the field's start, where a typed `#`, `@` or `p` opens it.

Rejected: a `Popover` for the calendar. Below 640 px it becomes a modal sheet and from 640 px it is portalled with its own focus model; the line's calendar must keep the focus in the field (quick-add-calendar). Rejected: anchoring every suggestion list to the caret. Measuring a caret in a textarea needs a mirror element; the token list already reads well under the field when typing.

### D5 Scrollbars with standard properties

One rule gives every floating surface, sheet, menu and listbox, and their descendants, `scrollbar-width: thin` and `scrollbar-color: var(--ot-border-input) transparent` (the control edge, 3:1 against the surface). Forced colours reset the colour to `auto`. No `::-webkit-scrollbar` rule: in Chromium and WebKit it replaces overlay scrollbars with permanent classic ones, so macOS, iOS and Android keep their own. Each theme block sets `color-scheme` (light, or dark in both dark blocks), so native scrollbars and controls follow a theme chosen against the system.

Rejected: styling every scroller in the app. The side scrollers have their own rule (`ui-scroller`), and the page's scrollbar should stay the platform's.

## Interface budget

No chrome is added to any screen: the calendar and lists float over the list instead of pushing it down, which removes one region from the flow. No task property, sidebar destination or shortcut is added. Scroll regions: the calendar panel scrolls only when the window is shorter than it.

## Data model, size and memory

No data model change, no op field, no dependency (Floating UI is already in the bundle). The first-load bundle grows by the few hundred bytes of `FloatingPanel` and the CSS rules.

## Phone

Below 768 px the phone screens use the sheet's own date tool and suggestion placement, both unchanged. Shared parts the phone also renders change only in metrics: menu items keep their touch height, elevation is two layers, sheets get the thin themed scrollbar where the platform draws a classic one.
