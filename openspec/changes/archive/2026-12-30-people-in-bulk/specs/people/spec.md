## ADDED Requirements

### Requirement: Several people at once
In Everyone the user SHALL be able to select several people, from the page's menu, with `Ctrl`/`⌘` or Shift and a click, or with the keys tasks and notes use, and then put them all in a circle or take them out of one they are all in, make a new circle of them, set how often to hear from them, or archive them. Each action SHALL be one step of Undo and work offline. While people are selected a tap SHALL tick instead of opening, swipes SHALL rest, and nobody SHALL move in the list; the pinned SHALL be tickable where they stand. Somebody archived SHALL not be ticked, and a circle that fills itself SHALL not be offered. The selection SHALL stay on the device and never be synced.

#### Scenario: Three into Family
- **WHEN** the user ticks three people and chooses Family
- **THEN** all three are in Family beside the circles they had, the ticks go, and one Undo takes all three out

#### Scenario: Archived together
- **WHEN** the user ticks two people and chooses Archive
- **THEN** both leave the list with the reminders of their dates, and one Undo brings both back

### Requirement: Circles after an import
After an import that added people without a circle, People SHALL show them one at a time with their name and the circles; choosing a circle SHALL put them in it and show the next. The user SHALL be able to skip somebody, go back, make a new circle, give them a rhythm of their own, and close at any time; what was chosen until then SHALL stay. Going back SHALL show the circles they are in; choosing one again SHALL take them out, and choosing another SHALL replace the one given in this step. It SHALL not be shown when nobody without a circle was added.

#### Scenario: Twenty people
- **WHEN** the user imports 20 people from a file and taps a circle for each
- **THEN** 20 taps later everyone is in a circle and the list is shown

#### Scenario: A second thought
- **WHEN** the user puts Ada in Family, goes back and chooses Work
- **THEN** Ada is in Work and not in Family

#### Scenario: Only updates
- **WHEN** an import changes a number of somebody already here and adds nobody
- **THEN** nothing is asked

### Requirement: People in the phone's tab bar
People SHALL be one of the places the phone's tab bar can hold (`appearance-preferences` "Tab bar places") while the user has People on, and SHALL be current on the list and on every person's page. With People off the bar SHALL show a default place instead and keep the stored choice.

#### Scenario: In the third place
- **WHEN** the user chooses People in the third row of Tab bar
- **THEN** the third tab opens People and is current there

### Requirement: Keys in the list of people
On the views of People that list people as rows, `j` or `↓` and `k` or `↑` SHALL move to the next and the previous person, Enter SHALL open the focused one, and `c` SHALL say the user was in touch with them today. In Everyone `x` or Space SHALL tick the focused person, Shift with an arrow SHALL extend, `Ctrl`/`⌘`+`A` SHALL tick everybody, and with somebody ticked `.` SHALL open the circles, `e` SHALL archive and Escape SHALL end the selection.

#### Scenario: Down to Bea
- **WHEN** nobody is focused and the user presses `j` twice and then `c`
- **THEN** the second person was in touch today
