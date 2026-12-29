## ADDED Requirements

### Requirement: Editing a person beside their page
Where the side panel docks beside a page (900 px and wider), Edit person SHALL open in it next to the person's page instead of a dialog, with the same fields and checks as New person and Save and Cancel at its bottom edge. Close and Escape SHALL close it without saving; another page SHALL close it. Narrower screens and New person SHALL keep the full-screen form. Saving writes operations, so it works offline and converges.

#### Scenario: Edit beside the page
- **WHEN** the user opens Marco's page on a wide screen and chooses Edit
- **THEN** the form opens in the side panel, the page with what is open with Marco stays in view, and no dialog covers it

#### Scenario: Save closes the panel
- **WHEN** the user changes Marco's nickname in the panel and saves
- **THEN** the panel closes and the page shows the new nickname

#### Scenario: On a phone
- **WHEN** the user taps Edit on Marco's page on a 390 px phone
- **THEN** the form fills the screen as before, with Save and Cancel at its bottom

#### Scenario: Another person
- **WHEN** the panel is open for Marco and the user goes to Lena's page
- **THEN** the panel closes and nothing is saved
