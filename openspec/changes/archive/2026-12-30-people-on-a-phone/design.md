# Design

Drawn as `Proposals/people-on-a-phone`: **Circles A: Rows** and **Circles B: Cards with a line of faces**, **Orbit A: Every ring** and **Orbit B: One circle**. The maintainer chose Circles B and Orbit A.

## D1. Circles

The colours and faces are what the view is for, so they stay and only take less room: five places on a line, the last one "+3" when there are more. Who stands there is chosen as in Orbit, those longest over their rhythm, and in the circle's order. How long it has been does not fit under a face of that width; it is on the rows, which are `PeopleList`, so a swipe and the menu work here as in Everyone. The whole title opens the card, since a circle of three has no "+3". What is open is kept while the app is open, not on the device: it is where somebody was, not a preference.

## D2. Orbit

`phoneOrbit` leaves out empty rings and spaces the others by at least a face, so rings cannot meet; on a ring the faces are at least a face apart, and none stands on a name. What is left between two rings is how far somebody drifts out. With too many people those longest over their rhythm are shown: the nearest are the ones that need no looking after. A ring is chosen by its line, its name (a button, for keyboard and screen reader) or its "+3".

## D3. Places

`PeopleList` in place of the bare rows, so every view behaves the same.

## Interface budget

A phone loses the row with the choice of circle above the picture. No row above a list, task property, sidebar destination, scroll region or shortcut is added.
