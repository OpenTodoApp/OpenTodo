## ADDED Requirements

### Requirement: Named queries in the Filter menu
The Filter menu of the Inbox, Today, Upcoming and a project SHALL list the person's named queries after the quick filters, each one checkable line with its name, checked while the list's query filter is that query, Custom… then not being checked. Choosing one SHALL set the list's query filter to its query, as Custom… does, and choosing it again SHALL clear the filter. "Add filter…", after Custom…, SHALL show a name field and a query field in the same panel; Save SHALL refuse an empty name or a query the parser rejects, showing the parser's error, and otherwise SHALL save the named query and apply it. "Edit quick filters…" SHALL list the named queries after the quick filters, each with Edit, which shows the same fields in place, and Remove; each change SHALL apply at once. The named queries SHALL be one preference of the account, in the person's order, synced to the person's devices through the op log as one last-writer-wins value and encrypted like a saved view's name and query on an account with end-to-end encryption; a malformed value SHALL read as none, an incomplete entry SHALL be ignored, and a client that does not know the preference SHALL be unaffected. They SHALL be added, changed and removed offline like any other preference and converge when the device syncs; the query filter each one sets stays the list's per-device choice.

#### Scenario: Save a query once
- **WHEN** the user chooses Add filter… in a project, names it "Actionable" with the query `(no date | due before tomorrow) & !subtask` and saves
- **THEN** the project lists only the matching tasks, and the Filter menu of every list lists "Actionable" after Unestimated, checked here

#### Scenario: An invalid query is not saved
- **WHEN** the user enters the query `p1 &` in Add filter… and saves
- **THEN** the query field shows the parser's error and nothing is saved

#### Scenario: Edit and remove
- **WHEN** the user opens Edit quick filters…, edits "Urgent" to "Very urgent" and removes "Unplanned"
- **THEN** the menu lists only "Very urgent" after the quick filters, and another device of the account shows the same after it syncs

#### Scenario: Added offline on two devices
- **WHEN** two devices each add a named query while offline and then sync
- **THEN** both show the list of the later change
