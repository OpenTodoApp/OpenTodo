## ADDED Requirements

### Requirement: Role names as labels are capitalised
Where a role stands alone as a label (an option of a role select, a role chip or badge, the count beside a shared project's name) it SHALL be shown capitalised from the message catalog ("Editor", "Viewer", "Admin"), in the interface language; inside a sentence it SHALL stay lowercase ("Revoke the editor link").

#### Scenario: The Share dialog
- **WHEN** the owner opens a project's Share dialog
- **THEN** the role select offers "Editor" and "Viewer", each member's role chip reads "Editor" or "Viewer", and in German they read "Bearbeiter" and "Betrachter"
