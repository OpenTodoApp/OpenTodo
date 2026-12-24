# Design

## D1. A pill per habit

A pill is a `li` with the ring button (a `touch-target`, 20 px mark) and the title button, whose `after:` layer covers the pill so the whole pill opens the habit, as the card did. Height 2 rem, full radius, `bg-sunken` (hover `bg-hover`); a kept habit takes `ui-group-tint` and its title goes muted. The title is one line, never clamped below the list's width (`truncate` only past it). Pills flow with `flex-wrap gap-1.5`.

## D2. The measure

The measure (`measureText`, with the span for a plain habit) is the title button's `Tooltip` (screens never use the native `title`) and an `sr-only` span after the title, so it is still read; the Habits screen shows it in full. An amount habit's ring still fills by its share.

## D3. No fold

With pills a long list wraps onto a few short lines, so the stacked grid (`stripGrid`) and the "+N" link are removed with their measuring. Rejected: B · Rows (two or three columns of rows, the measure beside the name: tidier but taller) and C · One line (the phone's row everywhere: smallest, but a click before any check-in on a desktop).
