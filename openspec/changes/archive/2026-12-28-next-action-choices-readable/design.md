# Design

- Focus, not a hint: AGENTS.md cuts helper text, and a "↓ to choose" hint would be new text in every catalog (translations are never machine-made). Opening on focus is the issue's other expected option and matches touch. Nothing is chosen until an arrow key moves in, so Enter still adds typed text.
- Wrap, not widen or tooltip: the list sits in a dialog about 22 rem wide inside; wrapping reads the whole title at any width and keeps the combobox focus in the field.
- Interface budget: no new chrome, shortcut, screen or scroll region; the list is the one already there. Data model: unchanged; no new dependency, so no size impact.
