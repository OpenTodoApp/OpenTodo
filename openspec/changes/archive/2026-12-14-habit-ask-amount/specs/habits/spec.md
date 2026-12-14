## ADDED Requirements

### Requirement: Ask how much at a check-in
An amount habit SHALL have the additive field `habit_ask` (a boolean, false by default), converging by last-writer-wins and set offline in the habit form ("Ask how much at each check-in", shown with the daily target) or by the agent tools. While it is true, the check button of the Habits screen, the habit's page, Today's habits strip and the phone's Habits screen SHALL open a field for the day's amount, prefilled with `habit_step` and selected, instead of adding the step; saving SHALL add the typed positive amount to the day as Add N does (the device's own tally, so two devices offline add up), with an Undo, and Cancel or Esc SHALL add nothing. The button SHALL be named "Add an amount to <habit>". The menu's Add, Subtract and Set amount, and every place where no field can open (widgets, notification actions, the server's routes and tools), SHALL keep adding the step.

#### Scenario: A different amount each day
- **WHEN** Meditate has a daily target of 5 minutes, a step of 5 and asks how much, and the user presses its check button, types 20 and saves
- **THEN** today reads "20 of 5 minutes", is done, and one Undo takes the 20 minutes back

#### Scenario: Two devices offline
- **WHEN** the phone adds 10 minutes and the laptop 5 minutes to Meditate while both are offline, and both sync
- **THEN** both read 15 minutes for the day
