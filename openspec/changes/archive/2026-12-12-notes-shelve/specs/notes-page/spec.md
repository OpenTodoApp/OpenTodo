## ADDED Requirements

### Requirement: Shelved notes leave the lists
A shelved note SHALL not be shown in the List (Pinned and Recent), the Stream, the Graph or the sidebar's Notes space (pinned or recent), while the search field holds no words and no `shelved` chip. Words typed in the search field, and the command palette, SHALL find shelved notes, and their rows SHALL say "Shelved". The search word `shelved` SHALL make a chip that lists only shelved notes, combined with other chips as usual; the page menu's "Shelved notes" adds or removes the same chip. On the shelf the header counts the shelved notes, the Stream shows no composer, and rows do not repeat the word "Shelved".

#### Scenario: Out of the List and the Stream
- **WHEN** the note "Trip to Lyon" is shelved
- **THEN** it is in neither the List nor the Stream nor the sidebar's recent notes

#### Scenario: Found by search
- **WHEN** the user types "Lyon" in the search field
- **THEN** "Trip to Lyon" is listed with the word "Shelved" on its row

#### Scenario: The shelf
- **WHEN** the user types `shelved` and it becomes a chip
- **THEN** only shelved notes are listed
