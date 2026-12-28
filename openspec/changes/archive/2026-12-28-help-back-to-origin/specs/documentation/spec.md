# documentation Specification (delta)

## ADDED Requirements

### Requirement: Back from a guide
The back link of a guide in the Help view SHALL return to the page the guide was opened from: named "Settings" when that is a Settings page, which SHALL be the same section and sub-page, and "Back" for any other page. Following links from guide to guide SHALL keep that page. A guide chosen in Help itself, opened by its address or shown after a reload SHALL go back to Help's landing. The page SHALL be kept in memory only. This works offline.

#### Scenario: From Settings and back
- **WHEN** the user activates How to install in Settings → Capture, follows a link to another guide and activates the back link, which reads "Settings"
- **THEN** the Capture page they left is shown

#### Scenario: From another page
- **WHEN** the user opens Help beside Today, chooses Open in Help and activates the back link
- **THEN** Today is shown

#### Scenario: From Help
- **WHEN** the user opens Help, chooses a guide and activates the back link
- **THEN** Help's landing is shown
