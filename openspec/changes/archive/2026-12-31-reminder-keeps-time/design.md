## Context

A relative reminder stores `offset_minutes` from its due (09:00 for a date with no time) and `fire_at`, recomputed by whoever changes the due (web `reminderFollowUps`, server `reminderOpsForTaskAs`). Quick add turns "at 14:00" on a dated task into an offset, so the typed time is lost.

## Decisions

### D1. `at_time` on the reminder

An additive nullable field `at_time` ("HH:MM", kind `kNullableClock`), written only by quick add for a time of day on a dated task. It is not content and is ignored on other kinds. Older rows have none.

### D2. A new offset, from the offset itself

On a due change the offset becomes `ceil((offset − at) / 1440) · 1440 + at − anchor(newDue)`, where `anchor` is the due's time or 09:00. `at − offset` is the old due's time up to whole days, and that time lies in one day, so the day count needs neither the old due nor the order in which devices see changes. Both the offset and `fire_at` are written in the batch that writes the due, with the same timestamp. An older client that later moves only the date recomputes `fire_at` from the stored offset and gets the same time.

### D3. When to stop keeping the time

If `fire_at` is set and its wall time (in the due's zone, else the device's floating zone) is not `at_time`, an app without the field moved the reminder: it is left alone. Setting the offset or kind by hand (web panel, REST without `at_time`) clears `at_time`. A snoozed relative reminder also stops keeping its time, as before the change it followed the due once the due moved.

## Risks

- An older app that changes the due's *time* keeps the old offset: the reminder moves as it did before this change, and D3 then stops keeping the time. No wrong time is written by new code.
