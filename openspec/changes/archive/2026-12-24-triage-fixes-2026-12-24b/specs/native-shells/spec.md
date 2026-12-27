## ADDED Requirements

### Requirement: A widget's header after its sheet closes

When a widget's own sheet (the Android Project widget's picker or a widget's appearance sheet) changed a choice, the Android app SHALL draw the widgets again once the sheet has closed, so that the header shows the new project, view or appearance on home screens that put back the earlier header when the sheet closes.

#### Scenario: Picking another project

- **WHEN** someone taps the Project widget's title, picks "Garden" in place of "Work", and the sheet closes
- **THEN** the widget's title reads "Garden" and its list shows Garden's tasks
