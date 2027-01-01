## ADDED Requirements

### Requirement: An image's width in a note
An image in a note SHALL have a width: Full width (the default, as before), Medium or Small, a share of the text column that never passes its edges. While the image is selected in an editable note, a control beside its description SHALL set it. The width SHALL be an attribute of the image in the shared document, absent for Full width, so older clients keep it untouched; in Markdown it SHALL be the link title, `![alt](attachment:<id> "small")` or `"medium"`, and every reader of embedded attachments SHALL accept that form.

#### Scenario: Make a picture small
- **WHEN** the person selects a picture in a note and chooses Small
- **THEN** the picture takes about two fifths of the column, and the note's Markdown reads `![…](attachment:<id> "small")` on every device

#### Scenario: Full width writes nothing new
- **WHEN** a picture is set back to Full width
- **THEN** its width attribute is removed and its Markdown has no title
