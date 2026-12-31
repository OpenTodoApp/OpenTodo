## Context

The add bar (`bottom-bar`) is a raised surface with an accent focus edge. Project colours map to the palette's hues with `hueFor`.

## Decisions

### D1 · The tint is a CSS custom property on the bar's surface

The quick add finds the project chip of the line and, in the bar, sets `--bar-tint` to that project's palette hue (`var(--ot-hue-<hue>-solid)`) on the surface. The bar's CSS mixes it into the edge (40 %), a top wash (7 %) and the focus edge and ring. A colour that `hueFor` reads as slate sets nothing, so grey projects keep the accent. High contrast keeps its plain border, which wins over the tint.

## Interface budget

No new control, no text. Only colour on an existing surface.
