## MODIFIED Requirements

### Requirement: More features in the sidebar
While any feature the person can turn on is off, the sidebar's footer SHALL show, beside the notification bell, in the sidebar, the icon rail and the phone drawer, a quiet button with the `blocks` icon and a small unfilled number, named and titled "n more features". The features it counts SHALL be the current workspace's features that are off, when the person is its owner or an admin and the workspace is not All workspaces, and the person's own switches that start off and are off: Task templates (`task-templates` "Task templates switch"), People, Goals, Objectives (only while the workspace allows Reviews), Time sectors, Energy levels and Billing. It SHALL stay out of the destinations, favourites, projects, labels and views. Activating it SHALL open a sheet with, under short headings, the features a release added that the account has not been offered yet (New, first, each tile saying New instead of Off), the workspace's tiles for its owner and admins (as in Add more, in the same order, disabled under one line while offline), and the person's own switches (Just for you, working offline), each tile with its line and writing at once, What each one does, and "Hide this button". Opening the sheet SHALL record the new features it shows as offered by writing `seen:<feature>` into `tips` as one ordinary operation. The button SHALL leave when every counted feature is on. "Hide this button" SHALL write `features` and the shown new features into `tips` as one ordinary operation; after that the button SHALL show only while a new feature not yet offered to the account is off, counting only those, and SHALL leave once its sheet has been opened. Add features in More and Settings → Features stay. The button SHALL never show on a demo instance. Writes to `tips` work offline through the outbox and converge across devices, keeping every id.

#### Scenario: A new account
- **WHEN** a new owner who skipped the guide opens the Inbox on a 1280 px screen
- **THEN** the sidebar's footer shows the blocks button with 13 beside the bell, named "13 more features", and activating it opens a sheet whose first tiles are Task templates and People under New, then Notes with its line

#### Scenario: Workspace features all on
- **WHEN** an owner whose workspace has every feature on, and who never turned Task templates, People or Goals on, opens the Inbox
- **THEN** the button shows 7, and turning People on in the sheet sets the person's People switch

#### Scenario: All on
- **WHEN** the owner turns on the last counted feature that was off in that sheet
- **THEN** the button leaves the footer

#### Scenario: Hidden
- **WHEN** the owner chooses Hide this button in the sheet on the laptop, offline, and the phone syncs later
- **THEN** the button is gone on the laptop at once and on the phone after sync, and More still offers Add features

#### Scenario: A new feature after Hide
- **WHEN** an owner who hid the button before People existed, with People, Goals and Notes off, updates to the release that adds People
- **THEN** the button shows "1 more feature"; its sheet shows People first under New; once it is closed the button is gone, and Goals and Notes never brought it back

#### Scenario: A member
- **WHEN** a member who is not an admin opens a shared workspace with Notes off and Goals off
- **THEN** the button counts Goals and not Notes, and its sheet has no workspace tiles

#### Scenario: Task templates after Hide
- **WHEN** an owner who hid the button after People was offered, with Task templates and Goals off, updates to the release that adds Task templates
- **THEN** the button shows "1 more feature"; its sheet shows Task templates first under New; once it is closed the button is gone, and Task templates stays off
