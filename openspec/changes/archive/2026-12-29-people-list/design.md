# Design

## D1. The second line of a row

"6 weeks ago · Close friends". The circle is the one whose rhythm counts, else their first; circles that fill themselves are left out, since their rule already repeats what the row says. With neither a day nor a circle the row has one line: "never" on everybody just added would be noise. The warning colour marks the time only when they are due by `hearFrom`, the rule of Today. A pause is named in the circle's place, or it would leave no trace. A pinned face above the list shows the time in place of the open tasks while they are due. Who is archived or died keeps the words they had. The next date and what is open stay at the end; a phone has room for the first of them.

## D2. Order

A menu at the end of the search field's line, so the list gains no line above it, and shown with it from nine people on. It is kept on the device beside the view (`peopleViewStore`), as it is a way of looking and not data. Who has no day in touch, or no date, comes last, by name. Out of order by name the pinned faces are left out and the pinned stand in the list, or the person quiet the longest could be missing from the top. Ordered by next date, the date is named however far it is.

## D3. Gestures

The movement of a task's row is taken out of `useRowSwipe` into `useSwipe` and shared, so a person's row feels the same. Right is **In touch today**; left opens **Pause**. A side with nothing to do does not move: right when it is today already, left without a rhythm or while paused. The first time, the row shows the gesture once, as task rows do.

With a mouse, hovering or focusing the row shows a check and a menu in the place of its end. The menu also opens with a right-click, and on touch with a hold (`holdForRowMenu`), so every gesture has a control (WCAG 2.5.7). One menu serves the whole list; thousands of rows do not each carry one.

## D4. Another day

**Yesterday** adds that day at once. **Another day…** opens the form of the history, which also takes how and what about; a second form for the day alone would be one more to learn. On the page both are in a menu beside **In touch today**.
