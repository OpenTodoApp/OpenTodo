# Proposal

## Why

pixari found the top of the computer pages heavy (Factory OT-1663). Three headers were tried on the real app and 1 · Isola was chosen (OT-1679), built, and then turned down once seen: "Il riquadro stondato non è nello stile della pagina. E non capisco perché si sposta al centro." This change is the simple version: the same header, lighter, with nothing that moves.

## What Changes

- **No rule under the header.** From 768 px a page's own header has no line under it. Its band stays solid, so nothing of the list reads under the title, and a soft fade under it takes the line's place.
- **Quieter actions.** The header's actions (Ask, Filter, Display, ⋯, Help) are drawn in the faint tone, and in the normal tone while pointed at, focused or open. They are always there.
- **Nothing moves.** No capsule, no drawing in, no folding while the list scrolls.

Out of scope: the phone (below 768 px), the native screens, the bottom bar for quick add (a prototype, not chosen), a page that shows its title itself (an open note), and level-two headers.

Not **BREAKING**: no data, op, route, setting, environment variable or dependency.

Roadmap: none (a look change of an existing screen part; ROADMAP.md stays unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: a new requirement "Plain page header".

## Impact

- `web/src/ui/patterns/PageHeader.tsx`: `data-page-plain`, no rule.
- `web/src/index.css`: the fade and the quieter actions.
- Visual baselines of desktop pages change (the header's rule).
