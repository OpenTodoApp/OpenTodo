# Design

## D1: A device choice in Today's Display options

**Cards** is a row of Today's Display options, offered below 768 px only, with Show and Hide like **Completed tasks** beside it. It is stored in the device's meta table under `today.tilesHidden` (`true` while hidden; missing or anything else reads as shown).

Hidden, the phone Today leaves out the cards and the bar's ring that stands for them after they scroll away; the native Today view gets no tiles. Nothing else moves: the briefing, the agenda, the habits row and the list stay where they were.

Alternatives rejected:
- *A synced user preference* (the issue's suggestion): `user_prefs` has no field for it, and adding one means a new op schema field for a part of one phone screen. The other phone-only presentation choices (Colour by, the board's columns, folded groups) are per device too. If people ask for it to follow them, a later change can add a field and read the device key as its default.
- *A switch in Settings → General (this device)*: farther from the cards it hides; Display options is where Today's other "what shows" choices are.
- *Hide each card on its own*: three settings for one wish.

Reset leaves Cards alone: it puts back the list's synced options.

## Data model

None. One device meta key, `today.tilesHidden`; no op, no sync, no server change. Offline it works as online; two devices each keep their own choice.

## Interface budget

The panel gains one row on a phone's Today only. The list loses up to two rows of chrome when the cards are hidden, and gains none when they show. No new shortcut, no new string.

## Size

No dependency. The panel row is in the lazily loaded display panel; the list model reads one meta key.
