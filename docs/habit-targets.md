---
title: Targets and amounts
summary: Habits without fixed days ("three times a week", "every few days") and habits you count ("eight glasses"), how they are measured and how two devices add up.
audience: user
section: Guides
specs: [habits]
screens: []
order: 52
---
# Targets and amounts

<picture><source srcset="images/habit-targets-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/habit-targets-light.webp" alt="The Habits screen's week board: Gym under Morning with its check-ins of the week, reading 2 of 3 this week, and Water with each day filled by its share of 8 glasses, reading 3 of 8 glasses."></picture>

Some habits don't fit fixed days or a single tick. In the habit form, **How often** has **Times per week**, **Times per month** and **Every few days**, and **Amount** counts how much you do each day.

## Times per week or month

"Gym, 3 times a week" is offered every day until the week holds three check-ins, then rests until the next week: while it rests it stays off Today, the widgets, the Apple Watch and display mode. A day without a check-in is a rest day, never a miss. The week starts on the day set in **Week starts on** (**Settings → Account → Language and region → Date and time**); a month starts on the 1st.

- **The row** reads "2 of 3 this week". On the week board its days show the check-ins, the other days resting; on a narrow screen and a phone its week is one bar in three parts, after the earlier weeks as filled (met) or empty (not met).
- **The numbers** count weeks: a week is met with three check-ins, the streak counts met weeks in a row, and strength adds each week's share of the target. A week you were [away](away.md) for and did not meet is left out: it doesn't break the streak or count toward it.
- **At risk** means the days left in the week are fewer than the check-ins still needed, or the last two weeks were not met. Skipping isn't offered; **Not today** in the habit's menu moves it to tomorrow without a check-in.

## Every few days

"Stretch, every 2 days" counts from the last time you did it, not from the calendar. Kept on Monday, it is due on Wednesday; kept on Tuesday instead, it is due on Thursday. Any day can be checked in, early or late, and the check-in counts for that day. The days in between rest; only a day it was due and not kept reads as missed, and checking in later counts from that later day.

A forgotten day can be set afterwards from the thread or the month grid, any day of its history up to today, not only the days it was due: the next day it is due then counts from the latest day kept or skipped. The numbers count the days it was due. The repeat rule is `every 2 days after completion`; an avoidance habit keeps a calendar rule.

## Amounts

"Water, 8 glasses" adds a glass each time you press the check button (or the step you chose). The row reads "5 of 8 glasses". A day at 8 is done and checks in as any habit does; a day with less is partial and counts like the tiny version. The button's menu has **Subtract** and **Set amount…**, and a past day can be changed like any other.

For an amount that changes every day, tick **Ask how much at each check-in** in the habit form: the check button then asks for the day's amount instead of adding the step.

Each device adds to its own count of the day, so two phones adding glasses offline both count once they sync. **Set amount…** sets the day's total.

## From elsewhere

`log_habit` and `POST /api/v1/habits/{id}/log` take `{"amount": 1}` or `{"set_amount": 5}` ([Habits from elsewhere](habits-elsewhere.md)).
