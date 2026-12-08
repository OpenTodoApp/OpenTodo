## MODIFIED Requirements

### Requirement: Sidebar header row
The top of the sidebar SHALL be one header row holding the workspace control on the left (the current workspace's picture and name, see "Workspace picture"), then the search and commands button, then, in the Tasks space, the Add task button at the row's end (see "Add task in the sidebar"). The instance's mark and name SHALL be in the brand line at the sidebar's end, not in the header (see "Brand line in the sidebar footer"). The header row SHALL keep its left part a slot holding the workspace control, while its buttons and everything below the row stay unchanged. On the icon rail the row SHALL show the workspace's picture alone, centred, with the workspace's name as its tooltip and accessible name, and SHALL be followed at the top of the rail by Search and Add task (in the Tasks space), in that order, each as its mark alone with its name in the tooltip. The workspace's name SHALL be set in the interface typeface at the body size with the strong text tone. The header row SHALL be rendered from local data only and SHALL look the same offline.

#### Scenario: Header at rest
- **WHEN** a user opens the app on a 1280×800 screen in light and in dark
- **THEN** the sidebar starts with the workspace's 20 px picture, its name, the search button and the Add task button in one row of 40 px or less, and no tick-in-a-square image and no app mark is in the header

#### Scenario: Icon rail
- **WHEN** the user collapses the sidebar with `[`
- **THEN** the top of the rail shows the workspace's picture, then Search, then Add task; hovering or focusing the picture reads the workspace's name, and the footer holds no Search button

#### Scenario: Branded header
- **WHEN** the owner set a logo and the name "Acme Tasks"
- **THEN** the header row shows the workspace's picture and name, and the logo and "Acme Tasks" are in the brand line at the sidebar's end

#### Scenario: Replaceable left part
- **WHEN** the workspace control renders in the header's left part
- **THEN** the Add task and search buttons keep their place and shortcuts, the primary destinations start at the same vertical position, and the sidebar's tests for the destinations, groups and footer pass unchanged

#### Scenario: A long workspace name
- **WHEN** the workspace is named "Household and garden projects 2027" in the 256 px sidebar
- **THEN** the name ends with an ellipsis before the search button, the full name is the control's tooltip, and both buttons keep their size

#### Scenario: Notes space
- **WHEN** the Notes space is shown
- **THEN** the header row holds the workspace control and Search only, and Search stays where it is in the Tasks space

### Requirement: Add task in the sidebar
From 768 px, the sidebar SHALL show an "Add task" button at the end of the header row of the Tasks space, after Search, as a plus icon button of the same size and tone as Search. Its tooltip SHALL name the quick add key (`q`) in every case, and it SHALL be a button named "Add task" that announces the key. In the icon rail it SHALL show the plus alone under Search, its name in the tooltip. Activating it SHALL do exactly what the quick add key does on that screen outside a text field: on a list screen with a quick add, focus that quick add, whose task takes the view's defaults (the project of a project, today in Today, tomorrow in Upcoming, the label of a label, the location of a location, parked in Someday, assigned to the user in Assigned to me); elsewhere, open the command bar in Add mode, which takes the defaults of "Add mode". It SHALL NOT be shown in the phone drawer, where the add button is, nor in the Notes space. The phone's floating add button SHALL carry the same name, "Add task". Adding works offline through the same local operation as every quick add.

#### Scenario: Today
- **WHEN** the user is in Today and clicks Add task
- **THEN** the list's quick add has focus, and a task typed there and added is due today

#### Scenario: A project
- **WHEN** the user is in the project Work and clicks Add task, types `Draft agenda` and presses Enter
- **THEN** the task is added to Work

#### Scenario: A screen without a quick add
- **WHEN** the user is in Trash and clicks Add task
- **THEN** the command bar opens in Add mode with its field focused, and a task added there goes to the Inbox

#### Scenario: Keyboard
- **WHEN** the user tabs from the workspace control
- **THEN** the next stop is Search, then Add task; Enter on Add task does the same as a click, and the button is announced as "Add task" with the key `q`

#### Scenario: No row of its own
- **WHEN** the Tasks space is shown at 1280 px
- **THEN** no Add task row is under the space switch, and the first primary destination starts directly under the switch

#### Scenario: Phone
- **WHEN** the screen is narrower than 768 px and the user opens the menu
- **THEN** the drawer has no Add task button and the floating add button, named "Add task", stays the way to add

## ADDED Requirements

### Requirement: A project row's end yields to the name with a mouse
With a fine pointer from 768 px, a sidebar project row's menu button, hover count and members mark SHALL take no width at rest. They SHALL show over the end of the name, on the row's background, while the row is hovered or focused, while its menu is open and on the project on screen; the name SHALL NOT move. Touch, the rail and every count on are unchanged. "Shared project" and the count stay in the row's accessible name. It is the same offline.

#### Scenario: A long shared name with a mouse
- **WHEN** the shared project "Home renovation with a rather long project name", with 7 open tasks, is shown in the 256 px sidebar at 1280 px with a mouse and the pointer elsewhere
- **THEN** no members mark, count or menu button is painted on its row, and its name runs to within the row's end padding

#### Scenario: Hover and focus
- **WHEN** the pointer rests on that row, and on another visit the user tabs to it
- **THEN** the members mark, the count and the menu button show over the end of the name, and the name's text stays where it was at rest

#### Scenario: The menu
- **WHEN** the user moves the pointer from the row's name to its menu button and opens the menu
- **THEN** the row keeps its hover background and its trail while the pointer is on the button and while the menu is open

#### Scenario: The project on screen
- **WHEN** the user opens that project
- **THEN** its row shows the members mark and the count at rest, over the end of its name

#### Scenario: Unread changes
- **WHEN** the project has unread changes
- **THEN** its dot shows at rest after the name, as before

#### Scenario: Screen reader
- **WHEN** a screen reader user moves to the row
- **THEN** it is announced with its name, "Shared project" and "7 open tasks", whatever the row shows

#### Scenario: Touch and every count on
- **WHEN** the same sidebar is shown at 768 px on a touch screen, and on another visit with every count on and a mouse
- **THEN** the row is as before this change: on touch the mark and count show at rest, and with every count on the count shows at rest and the menu takes its place on hover
