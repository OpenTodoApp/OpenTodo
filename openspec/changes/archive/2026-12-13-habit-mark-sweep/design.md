## Context

`DayMark` draws a partial mark as an inline `conic-gradient(... Ndeg, transparent 0)`. Gradients are not interpolated by CSS transitions.

## Decisions

- **D1 A registered angle.** `@property --share { syntax: '<angle>' }` makes the share interpolable; the gradient reads `var(--share)` and the mark transitions `--share` with its colours, over `--duration-moment`. No JavaScript, no new dependency.
- **D2 Motion settings.** The reduced-motion rule limits transitions to colour and opacity, and motion "none" zeroes every duration, so the share changes at once there without a rule of its own.

## Data model

None.

## Interface budget

No new element, chrome, property or shortcut: the same mark, animated.
