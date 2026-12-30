# Design

Drawn as `Proposals/people-in-bulk`: **Selecting people**, **A: One person at a time** and **B: A list**. The maintainer chose A.

## D1. Selecting

`useSelection` and `SelectionBar` as tasks and notes use them, so ticks, ranges and Esc behave the same. With three actions the bar shows them itself; on a phone the rhythm and the archive go under ⋯. The pinned stay where they are, as faces that can be ticked, so nothing moves when the selection starts. Swipes and the row's own controls rest meanwhile. After an action the ticks go and the selection stays, for the next few people. Somebody archived cannot be ticked, and circles that fill themselves are not offered.

## D2. After an import

Asked only about people the import added without a circle; one that brings its circles, or only updates, ends as before. Each tap is written at once, so closing loses nothing. Going back shows the circle with a check: tapping it takes them out, tapping another replaces what was given here. A new circle asks for its name, colour and rhythm only. The import's own Undo is offered on closing when nobody was given anything; otherwise Undo starts with the last tap.

## D3. The tab bar

People is the user's own preference, not a feature of the workspace, so `PlaceContext` has a flag of its own. With People off the bar falls back as for any place that is off.

## D4. Keys

`c` completes a task in a list; here it says in touch today, the same "done". The moves go over the rows of every view that has them; the ticks only exist in Everyone.

## Interface budget

One item in the ⋯ menu and one section of the cheat sheet. No row above a list, task property, sidebar destination or scroll region is added.
