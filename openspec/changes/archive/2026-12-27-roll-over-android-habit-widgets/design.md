# Design

## Context

The launcher holds the last RemoteViews until the provider draws again. Setting up a habit can draw it directly, bypassing the shared next-day alarm. An alarm lost on restart and a later wall clock change can leave that view on yesterday. The old publisher also reduced every check to the last cell of a 28-day grid.

## Goals / Non-Goals

Show the same check, progress and action in the current cycle on a fresh and a cached publication. Preserve the actual days in the history. Keep recurrence rules in the engine. There is no new view, setting, permission or scoring rule.

## Decisions

1. The web engine supplies optional ISO dates for the end of a longer cycle and the check that satisfies it. A tiny check carries its own flag so it can still be upgraded beyond the history grid. A weekly target uses the configured first weekday. Single weekly and monthly schedules use calendar periods. Daily amounts and schedules with several dates in a period remain independently checkable. Keep the 28-day history and omit dates from locked rows. Reimplementing recurrence in the widget would split the rules across platforms.
2. On draw and on tap compare these dates with the logical date on the phone. For an older publication the date on the snapshot backs up the last cell. Keep a check only while its cycle is open and clear the counter when its period expires. A carried check has an actual date for Undo and never paints a check on a day without a record. Pending actions keep their dates through a refresh.
3. Reuse the one-shot day alarm and redraw from the saved handover. Arm the existing Calendar alarm when a habit is first drawn and restore it on system changes. Keep its existing delivery policy. An hourly network refresh cannot cover a disconnected phone. Android can batch the alarm, so a tap always checks the clock too.

## Risks / Trade-offs

Earlier versions lack cycle dates. After an update with an unlocked habit snapshot and no cycle dates, queue one connected refresh through the existing worker. Ordinary day changes need no connection. Optional fields preserve older readers. History, sync operations, storage schema and server routes stay unchanged. No new dependency or material container or memory cost. Existing layout and UI budget stay unchanged.
