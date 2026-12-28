# settings-navigation Specification

## MODIFIED Requirements

### Requirement: About section
Settings SHALL have an About section, visible to every account, that shows the server's version while online and a link to the in-app Help, the documentation on the website, the website, the OpenTodo Discord server, the OpenTodo account on X and the source code, a What's new card (OpenSpec `whats-new`), and the Buy Me a Coffee and GitHub Sponsors links with a Supporter badge switch, off by default, that puts a Support OpenTodo button in their place, which opens the supporter page (OpenSpec `supporting-member`). The Feedback and problems row SHALL open the "Something isn't working" dialog (OpenSpec `feedback`) rather than the issue list directly. External links SHALL open in a new tab and load nothing into the app; they SHALL be shown offline too, since they are part of the client. The Discord row SHALL be found by the settings search under "discord", "community" and "chat". The X row SHALL be labelled Follow on X and SHALL be found under "x" and "twitter". The What's new card SHALL be found under "news", "changelog" and "what's new". The Feedback row SHALL be found under "feedback", "issue" and "bug". In a native shell the links, the switch and the button SHALL be hidden. For a supporting member (OpenSpec `supporting-member`) the support card SHALL show their stamp with the year, Read letter, Open album, See postcard, and the switches Stamp beside my name and Postmark finished days; for anyone else, outside a native shell, with the switch on, it SHALL also show a way to paste a key. For the owner it SHALL also offer to show the welcome note again.

#### Scenario: Member opens About
- **WHEN** a member opens `/settings/about` while online
- **THEN** the page shows "OpenTodo <version>", the What's new card, Open Help, the documentation, website, Discord, Follow on X and GitHub links, the Feedback and problems row, and the coffee button with the GitHub Sponsors link after it, and no welcome note row

#### Scenario: Feedback opens the dialog
- **WHEN** anyone activates Feedback and problems in Settings → About, online or offline
- **THEN** the "Something isn't working" dialog opens and the app has made no request

#### Scenario: Searching for the community
- **WHEN** anyone types "discord" or "community" in the settings search
- **THEN** the About section's Community row is offered and opening it lands on that row

#### Scenario: Searching for the news
- **WHEN** anyone types "news" or "changelog" in the settings search
- **THEN** the What's new card is offered and opening it lands on that card

#### Scenario: Searching for the X account
- **WHEN** anyone types "twitter" or "x" in the settings search
- **THEN** the About section's Follow on X row is offered and opening it lands on that row

#### Scenario: Searching for feedback
- **WHEN** anyone types "bug" or "feedback" in the settings search
- **THEN** the About section's Feedback and problems row is offered and opening it opens the dialog

#### Scenario: Following on X
- **WHEN** anyone activates Follow on X in Settings → About, online or offline
- **THEN** the X account opens in a new tab, and the app has made no request to X before or after the activation

#### Scenario: Owner reopens the welcome note
- **WHEN** the owner chooses Show it again in Settings → About
- **THEN** the welcome note opens, and closing it leaves Settings as it was

#### Scenario: A supporting member opens About
- **WHEN** a supporting member opens `/settings/about`, online or offline
- **THEN** the support card shows their stamp, the letter, the album, the postcard and the two switches
