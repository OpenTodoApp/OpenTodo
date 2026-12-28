# Design

## D1. One nullable number

`person.every` is a number of days: null goes by the shortest rhythm of their circles, as before; 0 is never; anything else wins over the circles, shorter or longer. `everyOf` (`web/src/lib/touch.ts`) and `Every` (`internal/persons/touch.go`) are the only readers, so Today, Orbit, Circles, the terminal and the tools agree; both read the same vectors. An older app ignores the field and goes by the circles. Like a circle's rhythm it is not encrypted.

When two people are merged the kept person's own rhythm stays, else the other's.

## D2. A pause is a day

`quiet_until` already held the day before which nobody is asked about. It only gets a choice of day and is shown. A person in touch while paused stays paused: the user said until when.

## D3. Screen

No new screen. In the person's **In touch**, the rhythm stands at the end of the heading's line, where Circles and Ties have their +, and opens a menu. **Pause** is a menu beside **In touch today**; while paused it is **Resume**. Without a rhythm there is nothing to pause, so neither shows.
