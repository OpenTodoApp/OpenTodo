# Design

## D1. A rule, worked out where it is shown

`circle.rule` is empty for a circle whose people are chosen. Otherwise it is a JSON object whose conditions must all hold: `circle` (the id of a circle with chosen people), `place` (compared without case, accents and double spaces), `quiet` (days since they were last heard from, or added when they never were), `open` (`any` or one group of tasks) and `birthday` (at most so many days away). Nobody is stored as a member: who is in it is worked out on the device from what is there already, so it is right offline, under encryption and the moment something changes. The web app and Go hold the same cases (`persons.vectors.json`).

A rule with a condition this version does not know finds nobody. Leaving the condition out would show people who do not belong, and the user could not tell why. Archived and dead people are never found: these are lists of people to do something about.

A rule cannot name a circle that fills itself, so there is no order to work out and no loop.

## D2. No rhythm

A rhythm on such a circle would move with who is in it: calling somebody takes them out of "not in touch for 3 months", and their rhythm with it. So it has none, and nothing of it reaches Today or Orbit. On a person's page only the circles they were put in are listed and can be ticked; the conditions of the others are on that page already.

Who was chosen before stays stored when a circle starts to fill itself, and is back when it stops. When nobody ever was, the form starts with who is in it at that moment.

## D3. A circle, not a list of its own

Two layouts were drawn (`Proposals/people-smart-circles`): A, a circle that fills itself, made in the form circles have; B, a filter over Everyone that is saved as a list in a column of its own. The maintainer picked A: it adds no place to go and no second word for a group of people.

## D4. AI apps

`list_people` names such a circle with who the app may see in it, and leaves it out when that is nobody, as for the other circles. Nobody can be put in one.
