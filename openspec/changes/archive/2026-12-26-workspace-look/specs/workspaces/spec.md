## ADDED Requirements

### Requirement: Your look in a workspace
Settings → Workspaces → *a workspace* → General SHALL offer every member a section "Your look in *name*" with a Light theme row, a Dark theme row, a Background picture row, a Tab title row and a Reset action, shown once something is chosen, that drops every choice of the section. Each theme row SHALL list "Same as Appearance" first, then the themes of its kind that Settings → Appearance offers. The Background picture row SHALL offer "Same as Appearance", and choosing, changing and removing a picture of the workspace with Off, Veil or Header, under the rules of `appearance-preferences` "Background picture per device". The Tab title SHALL be 1 to 60 characters; empty means none.

While a workspace is the device's current one, its theme of a side SHALL replace Appearance's choice of that side, its picture SHALL replace Appearance's picture, and its tab title SHALL name the page in the browser tab (`app-shell` "Page changes are announced"); a choice left as "Same as Appearance" follows Appearance. Mode, accent, density and every other appearance preference SHALL stay Appearance's. In All workspaces the app SHALL use Appearance. Switching workspace SHALL apply the new look at once, without a reload, and a start of the app SHALL paint the last applied look before the first frame.

The theme choices and the titles SHALL be the person's own: written as operations on their preferences row, editable offline with effect at once, converging per field by last-writer-wins, included in the export, and never applied for another member of the workspace. A workspace's picture SHALL stay on the device like Appearance's. A choice naming a theme this device cannot apply SHALL read as Appearance's choice without writing an op. A stored entry for a workspace the device does not know SHALL be kept when the person writes the field.

#### Scenario: A dark theme for Work
- **WHEN** the person picks a dark palette as Dark theme in "Your look in Work", the mode is Dark and they switch from Personal to Work
- **THEN** the app shows that palette in Work and OpenTodo Dark again when they switch back to Personal

#### Scenario: Same as Appearance
- **WHEN** Work's Light theme is "Same as Appearance" and the person changes the light theme in Settings → Appearance
- **THEN** Work shows the new light theme too

#### Scenario: Not for other members
- **WHEN** the owner of Family picks a theme and a tab title in "Your look in Family"
- **THEN** another member of Family still sees their own appearance in Family

#### Scenario: Synced and offline
- **WHEN** the person sets Work's tab title offline on a laptop and the laptop later syncs
- **THEN** the laptop's tab says "Today – Work" at once, and their phone's installed app shows it after sync

#### Scenario: A picture for one workspace
- **WHEN** the person chooses a picture with Veil in "Your look in Work" and none in Appearance
- **THEN** Work shows the picture behind the whole app, Personal shows none, and the picture is on this device only

#### Scenario: All workspaces
- **WHEN** Work has its own theme and the person chooses All workspaces in the switcher
- **THEN** the app shows Appearance's themes and picture and the tab says "Today – OpenTodo"

#### Scenario: Reset
- **WHEN** the person chooses Reset at the end of the section
- **THEN** Work's themes, picture and tab title are dropped and Work looks like Appearance

#### Scenario: A theme that is gone
- **WHEN** Work's Dark theme names one of the person's own themes and that theme is deleted
- **THEN** Work shows Appearance's dark theme, and no op is written

#### Scenario: Older client
- **WHEN** a device with an app version before this change syncs an account whose workspaces have their own look
- **THEN** it shows Appearance in every workspace and writes nothing
