## Context

The watch complication (widget-ring-dial D4) drew the iPhone Lock Screen dial in every slot. In a round slot on the watch it is about 45 pt, sits under the watch face's own time and looked like a second clock.

## Decisions

### D1. Today in a round slot: one number in a ring

Minutes to the next task when it is less than an hour away, written `19′`, with the ring at the share of the hour gone; otherwise the count of tasks left today with the ring at done out of done plus open (the iPhone ring's rule); a tick at zero. No label: "da fare" or "min" do not fit at real size (the maintainer asked for the number only). Locked: the count, no ring change. Before the first context: the count, as today. Alternatives shown in the prototype: B count only (the Todoist pattern), C minutes plus count (second line unreadable at real size).

### D2. Add task complication

`AddComplication` (round, corner) with `widgetURL(opentodo://add)`; the watch app registers the `opentodo` scheme and, on that URL, presents a sheet with one large `TextFieldLink`. watchOS opens text input only on a tap, so adding is two taps: the complication, then the button. The text goes to the phone as the watch's + already sends it (`WatchRequest.add`), so quick add on the phone reads dates and times. Both widgets ship in one `WidgetBundle` in the existing file, so the Xcode project needs no new file.

## Risks

- `widgetURL` on a watch complication is delivered to the app's `onOpenURL`; checked on a device after the next TestFlight (`mobile/AUDIT.md`).

## Data model

None.
