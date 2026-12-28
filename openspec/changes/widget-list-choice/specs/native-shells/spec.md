## MODIFIED Requirements

### Requirement: Project widget on the iPhone

On iOS 17 and later the app SHALL offer a **List** widget in the small, medium and large sizes and the Lock Screen's rectangular size, which shows one list from the last publication: Today, Upcoming, the Inbox, a published project or a saved view, in the list's order, with the Today widget's completion circles and row links. Its settings SHALL offer Today, Upcoming and Inbox, then the published projects, then the saved views (the projects and views none while the account is locked); each widget SHALL keep its own choice, and a widget with none SHALL show Today. Upcoming's rows SHALL go under a heading for their day. When rows are left over, the last line SHALL say how many more there are. In the medium and large sizes a + SHALL open quick add, where a new task takes the list's defaults as the list's own quick add gives them (due today for Today, tomorrow for Upcoming, the project for a project, none for the Inbox and a saved view). A tap outside a task SHALL open the list; a choice the publication no longer lists SHALL say so. A widget placed as the Project widget SHALL keep its project or view.

#### Scenario: Picking a project

- **WHEN** someone adds the List widget and picks "Garden" in its settings
- **THEN** it shows Garden's open tasks and count, and a tap on its header opens Garden

#### Scenario: Upcoming by day

- **WHEN** someone picks Upcoming and has a dentist appointment tomorrow and a train to book on Tuesday
- **THEN** the widget lists the dentist under "Tomorrow" and the train under Tuesday's date

#### Scenario: Add to the widget's list

- **WHEN** someone taps the + of a medium List widget showing Today and types "Call mum"
- **THEN** "Call mum" is added due today; from a widget showing Garden it is added to Garden

#### Scenario: A new widget

- **WHEN** someone adds the List widget and does not edit it
- **THEN** it shows Today

#### Scenario: Locked account

- **WHEN** an encrypted account is locked
- **THEN** the settings offer only Today, Upcoming and Inbox and the widget shows the count only
