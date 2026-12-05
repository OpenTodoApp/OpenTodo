# Spec Delta

## REMOVED Requirements

### Requirement: Inbox source lines
**Reason**: The second line under every Inbox row ("Added · 5 min ago") doubled the rows' height and made the Inbox unlike every other list. When a task was created is in its History, and where it came from is its origin item, at the row's end as in every list (see `task-list-presentation` "Metadata language").
**Migration**: None. The origin item replaces the line on Inbox rows; the task page and History are unchanged.
