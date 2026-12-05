# Design

## D1. A row in the page, not in the header

A page header carries at most two visible actions (interface guide rule 2, `MAX_HEADER_ACTIONS`). Three logging buttons don't fit there. Splitting them, with Check in in the header and the others elsewhere, would keep the problem. So the row is the first thing in the page body, above the tiles, at every width. On a phone, Check in already sat there, because the header's actions sit in the page under the bar; the phone page only gains the two buttons. On the desktop the header keeps its title, facts and menu.

With "Skip this day" in full, the three buttons took two lines on a 390 px phone. The third button therefore reads **Skip**, an existing catalogue string, with "Skip this day" in its tooltip. The three then share one line at 360 px in English. The row still wraps (`flex-wrap`), so in longer languages a button moves to a second line instead of pushing the page sideways. Check in keeps the secondary style. Tiny version and Skip are ghost buttons, so the first choice stays the obvious one.

## D2. Same conditions, same actions

The buttons call `checkInWithUndo(id, true)` and `skipWithUndo(id)`, with the conditions the menu items had. Tiny version shows while the day is not kept and the habit has no amount. Skip this day shows while the habit is due today or earlier, not kept, and has no target and no amount. The menu items go, so each action has one place on the page.

## Data model and budget

No data model change. The page header's visible actions drop from one to none. No list chrome row, task property, destination, scroll region or shortcut is added.
