## Context

phone-calm took controls out of the phone's bars and cards. This change does the same for repeated text and crowded lines found by walking the demo data at 390 px (touch, light theme). Every item reuses an existing component and adds a prop or a condition. There is no new screen.

## Goals / Non-Goals

**Goals:** each fact said once on a phone screen, and no line that wraps because it holds too much.

**Non-Goals:** any change at 768 px and up, any new feature, any change to the briefing's wording.

## Decisions

**D1. Up next only with a choice.** `TodayGlance` shows Up next while Today lists two open tasks or more. With one, the row under the cards is the same task.

**D2. The briefing speaks for an empty Today.** On a phone, when Today's briefing is `done` or `clear`, the empty state is not drawn. The briefing already says the day is over and what tomorrow starts with. With the briefing off in settings, the empty state shows as before.

**D3. A brief Upcoming briefing.** `BriefingText` takes `brief`. In `upcoming` mode it keeps the lead and the facts sentence, and leaves out "Every day still has room." and the tomorrow sentence. `ListHeader` passes `brief` from the phone list only. The desktop keeps the whole paragraph.

**D4. Distinct quick days.** A helper, `distinctChoices`, keeps the first quick choice for each date. The phone's date sheet and the quick add's date chips use it. `quickChoices` itself is unchanged, because the row's Schedule sheet and the desktop pickers read Next week by its id.

**D5. A one-line subtasks head on a phone.** Below 768 px the bar and the percentage are hidden (`max-md:hidden`), and the heading does not wrap. The count says the same. The One at a time switch stays. On a touch screen a switch with no description centres its label on its 44 px target, so the label sits level with the switch rather than at the target's top.

**D6. The task menu on the phone page.** With `step` set (only the phone page sets it), the place ("4 of 10") is the description of Next task only. Attach and Add a link are not drawn, because the Attach chip offers both. Where the task is read-only, neither the chip nor these items show, as before.

**D7. Members by name of count.** The phone line uses the existing plural "{n} members". The role is left out: what it changes for the person is said by Read-only.

**D8. A tick at the commit distance.** `useRowSwipe` remembers whether the offset is at `SWIPE.commit` or beyond. Crossing it outward plays `tick()`, which respects the Haptic feedback preference. Crossing back and out again ticks again. A flick that acts below the distance does not tick.

## Risks / Trade-offs

- [Hiding Up next with one task drops its "in 40 min"] The row shows the time. Accepted.
- [D4 can leave two choices on a Sunday] Better than four buttons for two days.
