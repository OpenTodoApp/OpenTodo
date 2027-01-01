## ADDED Requirements

### Requirement: Hide empty sections
A project's List layout, a reusable list included, SHALL offer **Empty sections** with Show, the default, and Hide in its Display options while it is grouped by Section. With Hide, a section with no open task, no Later task and no completed task shown under it SHALL not be listed; one line after the last section SHALL say how many sections are hidden ("3 empty sections") with Show, which lists them in their places on this device, and then Hide. A hidden section SHALL come back as soon as a task is in it. A section the person adds in that list SHALL stay shown until they leave the list. In the web app, while a task is dragged, every hidden section SHALL show, so it can be dropped there; the native lists draw the line as a folded heading that shows them. Hidden sections SHALL stay in a task's Section choice and in quick add. The Board layout, other groupings, the Inbox and every other page SHALL show sections as before. The choice SHALL be stored per project in the person's preferences of that project (`empty_sections`, `hidden` or empty) and synced like Completed tasks: written locally first as one operation, working offline, last writer wins, personal on a shared project, and an empty or unknown value SHALL read as Show without being rewritten.

#### Scenario: Grocery list with empty aisles
- **WHEN** the reusable list "Groceries" has the sections Fruit, Dairy, Bakery, Frozen and Drinks, only Fruit and Dairy hold items, and the person chooses Empty sections → Hide
- **THEN** the list shows Fruit and Dairy with their items, says that 3 sections are empty, and the choice reaches the person's other devices after sync

#### Scenario: Bring them back
- **WHEN** the person chooses Show on that line
- **THEN** Bakery, Frozen and Drinks appear in their places in the list, and Hide folds them away again

#### Scenario: A section fills up
- **WHEN** empty sections are hidden and the person adds "Bread" to Bakery from quick add
- **THEN** Bakery appears in its place with "Bread" and the count of hidden sections drops by one

#### Scenario: Drop into an empty section
- **WHEN** empty sections are hidden and the person drags "Milk" from Dairy in the web app
- **THEN** Bakery, Frozen and Drinks show while the drag lasts, and dropping "Milk" on Frozen moves it there

#### Scenario: A new section stays
- **WHEN** empty sections are hidden and the person adds the section "Household"
- **THEN** "Household" is shown, empty, until the person leaves the list

#### Scenario: Board unchanged
- **WHEN** the same project is switched to the Board layout
- **THEN** every section shows as a column, the empty ones included

#### Scenario: Personal on a shared project
- **WHEN** Ana hides empty sections in the shared list "Groceries"
- **THEN** Ben, a member, still sees every section

#### Scenario: Default unchanged
- **WHEN** a person never changed Empty sections
- **THEN** every section shows as before
