# Design

Drawn as `Proposals/person-page`: **A: No band on a phone** and **B: The band stays**, with a detail being corrected and somebody just added. The maintainer chose A.

## D1. The top

The band is decoration; without it the open tasks start about 115 px higher on a phone. It stays where the page is wide, and a top picture (`person-pictures`) stays everywhere, since somebody chose it. The section In touch of the details moves under the name, so it is said once. The rhythm is a menu there, and the pause its last item: a pause is a rhythm put aside, and a button of its own was one more on a row of four. After **In touch today** the button stays, done, so nothing jumps under the finger.

## D2. One Add

A menu with the groups, a loan and a day in touch. On a phone the round button opens it, as it starts a note on Notes and a person on People; it stood on no person's page before, because each group had its own +. A chosen group appears with its line to type on, and leaves again when nothing was added.

## D3. Correcting in place

`PersonForm` draws only the fields of one section (`part`), so what is checked and saved is the same as in the whole form, and Save compares with what was shown. One section at a time: two open forms could lose what is typed in one. The end of the details offers the first three things that are missing and the rest under More. Circles keep their menu, behind the same pencil. A tie is changed from its own menu.

## Interface budget

The header loses an action (Edit, now in ⋯). No row above a list, task property, sidebar destination, scroll region or shortcut is added.
