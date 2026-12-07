# Design

## Context

Rule 5 of the interface guide says where a shortcut is shown: tooltips, menus, the palette, the cheat sheet and the sequence spotlight, and as a badge in the chrome only while "Show shortcut hints" is on. The bar in `AGENTS.md` cuts taglines, helper text and secondary labels. Several screens grew lines that do neither. Each one was found in a `make shots` image and checked in the code before removal.

## Decisions

### D1. Remove, do not move

Each line is deleted, not moved into a tooltip or a new place. A key is already in its control's tooltip or menu item and in the cheat sheet, which the registry generates. A fact that matters is already on screen elsewhere:
- Trash: each row reads "n days left".
- Statistics: the bars of "Where does my time go?" read counts, not durations, when nothing is tracked, and the chart's accessible summary says "Completed tasks per project".
- Filter syntax: Help has it.

Rejected: shortening the lines. A shorter tagline is still a tagline.

### D2. The Process button keeps its tooltip

The `P` keycap leaves the button's label. The tooltip ("Process the Inbox one task at a time · P") and `aria-keyshortcuts` stay, so the key is still discoverable and announced.

### D3. The palette footer keeps ↑ ↓ and Enter

The finding names only the prefix sentence. The keys that choose and run are the palette's own controls, as in every command bar, and the interface guide lists the palette as a place where keys belong. The prefixes are in the cheat sheet (`note.bar-prefixes`) and in `docs/search.md`. A phone keeps its segmented control.

### D4. The assistant's empty state

The page's 160 px faded watermark is replaced by the small 24 px mark the sheet already draws, so both layouts are the same. The live spec still requires the mark. The greeting is one line. The explanation paragraph goes. "Start from a skill" becomes the section's screen-reader heading, so the starters keep their name. A lone × above the cards read as stray, so "Hide the skill suggestions" moves into the Skills menu (shown while the starters are). The line under the composer stays: it names where a turn is sent (the provider or "Model server", and the model), which is a privacy fact, not helper text.

### D5. Badges on a coarse pointer: no product change

The stylesheet already hides `.ui-kbd` and `[data-kbd-hint]` without a fine or hovering pointer, until a hardware key is pressed (touch-keyboard-hints). The shot's badges came from the harness pressing `j` and `x`. `tickTwo` now uses the phone's own path on a touch-only device (the bar's menu, Select tasks, two ticks), which is also what a person does. Overlays that need a key (the bulk toast presses `4`) keep the keyboard.

### D6. Share dialog

The paragraph after the people list goes. Each link section keeps one consequence line, so the two kinds of link read apart and the public link says what a stranger sees: the invite card reuses "A link adds whoever opens it. It works once and expires after the time you choose.", and the public link keeps the first sentence of its old paragraph (its translations are the first sentence of the old ones). The Help link stays at the foot, aligned to the end. The status line after an email invitation ("If … has an account on this server …") is a response to an action, not an explanation, and stays.

## Data model, size

No data, op or sync change. The web bundle gets a little smaller (36 messages and the filter syntax table go). No dependency.

## Interface budget

Only removals. Rows of chrome above a list's first item: unchanged (2), and Timeline, Month and Plan lose a line of text. Scroll regions, task properties and sidebar destinations are unchanged. No new shortcut.

## Risks / Trade-offs

- A first-time user no longer reads the calendar or timeline keys on screen. The keys are in each control's tooltip, the cheat sheet (`?`) and Help, and the spotlight appears after a hesitated `g`.
- "Where does my time go?" falls back to completions when nothing is tracked; each bar's value names its unit ("1 task"), so it never reads as time.
- An empty filter query lists every open task (the query `open`), so the page under the filter is never blank.
