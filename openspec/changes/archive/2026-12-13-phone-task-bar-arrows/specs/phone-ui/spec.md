## MODIFIED Requirements

### Requirement: The task page's bar, Back and the menu
On a phone the task page's bar SHALL hold Back, named by the list the task was opened from, and the task's menu, and no other control unless the person keeps the arrows there. When the task was opened from a list, the menu SHALL start with Next task, carrying the task's place in the list ("4 of 10"), and Previous task, each disabled at the list's end, followed by **Arrows in the bar**, a check item that is off by default; `j` and `k` SHALL step as before. While Arrows in the bar is on, the bar SHALL hold Previous task and Next task between Back and the menu, each one tap and disabled at the list's end, and the menu SHALL leave out its Next task and Previous task and carry the place in the list on Arrows in the bar. The choice SHALL be stored on the device only, never synced, and SHALL work offline. The menu SHALL NOT offer Attach or Add a link, which the Add row holds.

#### Scenario: Step from the menu
- **WHEN** the person opens the fourth of ten tasks of Today on a phone, opens the menu and chooses Next task
- **THEN** the fifth task's page shows in place, and its menu says "5 of 10" once, under Next task

#### Scenario: Arrows kept in the bar
- **WHEN** the person turns on Arrows in the bar in the menu of the fourth of ten tasks of Today, then taps the bar's Next task
- **THEN** the fifth task's page shows with Previous task and Next task in its bar, its menu offers no Next task or Previous task and says "5 of 10" on Arrows in the bar, and another device of the person still shows Back and the menu alone

#### Scenario: Attach from the Add row only
- **WHEN** the person opens the menu of a task they may change on a phone
- **THEN** the menu offers neither Attach nor Add a link, and the Add row at the end of the cards offers both
