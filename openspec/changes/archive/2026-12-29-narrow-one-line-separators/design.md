# Design

## Context

TaskRow already marks the first row of each group after the first in a section. Two CSS rules generate the line for Detailed or for a row at least 40 rem wide.

## Decisions

Generate the existing pseudo-element once inside the screen-only desktop media query. A second narrow-width rule would duplicate the same declaration. Keep the 40 rem breakpoint for property placement and leave the group markers, inset, soft border token and pointer handling intact.

This reuses the established pattern. The interface budget is unchanged, with no additional chrome, actions, properties, navigation, scrollers or shortcuts. No data model, sync, dependencies, runtime memory or material image size impact. The same CSS works offline.

## Risks and verification

An extra line inside a tree would split the group. Verify a parent, visible descendants and a following sibling beside an open panel in light and dark. Compare at wide desktop and phone widths to catch changes outside the narrow case.
