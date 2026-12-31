## MODIFIED Requirements

### Requirement: Your apps at the foot of the sidebar
The sidebar's footer SHALL show the person's other apps as a row of icons above the account row, each the app's own mark, without its name beside it. Each icon SHALL be a link to the app's address, in the same tab, with the app's full name as its tooltip and accessible name; when two entries are the same app, both SHALL add the host. The icons SHALL form a navigation landmark named "Your apps", SHALL be reachable with the keyboard, and SHALL be at least 32 px high with a fine pointer and 44 by 44 CSS pixels with a coarse one. Their order SHALL be OpenTodo, Family, Read, Wall, then later apps, then by address. The app the person is in SHALL NOT be in the row. With no other app there SHALL be no row, no gap and no hint. On the icon rail the icons SHALL stack above the avatar; below 768 px the row SHALL be in the drawer's footer. The row SHALL be drawn from local data and stay in place offline. A link SHALL send no referrer.

#### Scenario: One click on a computer
- **WHEN** a person with Family and Read opens OpenTodo at 1280 px
- **THEN** the marks of Family and Read are above their name at the foot of the sidebar, without words, and activating Read's opens Read in the same tab

#### Scenario: Two taps on a phone
- **WHEN** the same person opens the drawer on a 390 px wide phone and taps Family's mark
- **THEN** Family opens

#### Scenario: OpenTodo alone
- **WHEN** a person with no other app opens OpenTodo
- **THEN** the footer is as it was before this change

#### Scenario: Screen reader
- **WHEN** a screen reader user reaches the row
- **THEN** they hear the landmark "Your apps" and the links "OpenTodo Family" and "OpenTodo Read"

#### Scenario: Two homes
- **WHEN** the list holds two Family addresses
- **THEN** two icons show, named "OpenTodo Family, home.example.com" and "OpenTodo Family, lake.example.com"

#### Scenario: Wall
- **WHEN** a person connects OpenTodo Wall to their OpenTodo
- **THEN** its mark comes after those of Family and Read, and its link is named "OpenTodo Wall"
