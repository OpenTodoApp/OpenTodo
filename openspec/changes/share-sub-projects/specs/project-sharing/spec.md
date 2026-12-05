## ADDED Requirements

### Requirement: Sharing a project with its sub-projects
Adding a member or granting a group on a project SHALL optionally include its sub-projects, and removing a member or a group grant SHALL optionally include them too. The sub-projects included SHALL be the live projects below the project at any depth that the actor can see (their own, and the shared projects they are a member of) and on which the actor may make the same change under the role rules. A sub-project another account keeps private SHALL never be changed, counted or named to the actor. An unshared sub-project the actor owns SHALL be shared as part of the change. The project and every included sub-project SHALL change in one transaction, each authorized as if the change were made on it alone. An included add SHALL never lower a role a person already holds on a sub-project. An included remove SHALL remove only that person's direct grant or that group's grant, never the owner, and access through another group SHALL stay. Each sub-project SHALL remain a separately shared project afterwards. A sub-project created or moved under the project later SHALL stay private until shared. The routes `POST /api/v1/projects/{id}/members`, `POST /api/v1/projects/{id}/grants`, `DELETE /api/v1/projects/{id}/members/{userId}` and `DELETE /api/v1/projects/{id}/grants/{groupId}` SHALL take `subprojects` (a boolean in the body, or a query parameter on the deletes) and SHALL answer, beside their usual result, the sub-projects that changed and those skipped with a reason (`forbidden`, `already_member`, `not_in_workspace`, `project_id_conflict`, `encrypted`, `owner_must_transfer` or `limit`); a removal that includes sub-projects SHALL answer 200 with only them instead of 204. One change SHALL reach at most 200 sub-projects, in walk order, and report the rest as skipped with `limit`. A refused sub-project SHALL stay exactly as it was. The walk SHALL follow a sub-project only when its owner can see its parent, and the server SHALL refuse a project `parent_id` op that names a project its author cannot see. An invitation created by such an add SHALL record the sub-projects included when it is made, and on acceptance SHALL apply the change only to those still under the project, with the inviter's rights at that moment. Each role change on a sub-project SHALL be recorded in the audit log with that project's id. Sharing changes membership, never data, so it needs a connection, writes no operation, and every device of every affected person converges on its next sync, as with any membership change.

#### Scenario: Share a project and its sub-projects
- **WHEN** Alice owns "Home" with the sub-projects "x" and "y" (and "y / z" under y), and adds Bob as `editor` to Home with sub-projects included
- **THEN** Bob is an editor of Home, x, y and y / z, his devices receive all four on their next sync, under the same tree, and the answer lists x, y and y / z as changed

#### Scenario: Without the option
- **WHEN** Alice adds Bob to Home without `subprojects`
- **THEN** only Home is shared with Bob, as before

#### Scenario: Another member's private sub-project
- **WHEN** Carol, an editor of Home, has put her own unshared project "Carol's list" under Home, and Alice adds Bob to Home with sub-projects included
- **THEN** "Carol's list" stays private to Carol and the answer does not name it

#### Scenario: Not allowed on a sub-project
- **WHEN** Dan is an admin of Home but only a viewer of its sub-project "x", and adds Bob as `editor` to Home with sub-projects included
- **THEN** Bob is added to Home and to the other sub-projects, x is reported as skipped with `forbidden`, and Bob gets nothing on x

#### Scenario: Never lowers a role
- **WHEN** Bob is already an admin of "x" and Alice adds him to Home as `viewer` with sub-projects included
- **THEN** Bob stays an admin of x and becomes a viewer of Home and of its other sub-projects

#### Scenario: Remove from the tree
- **WHEN** Alice removes Bob from Home with sub-projects included, and Bob is also an editor of "y" through the group "Adults"
- **THEN** Bob's direct grants on Home, x, y and y / z are gone, he keeps y through Adults, and his devices purge Home, x and y / z on their next sync

#### Scenario: A sub-project added later
- **WHEN** after sharing Home and its sub-projects with Bob, Alice creates the sub-project "w" under Home
- **THEN** w is private to Alice until she shares it

#### Scenario: An invitation reaches the sub-projects listed when it was made
- **WHEN** Alice adds Bob, a stranger, to Home with sub-projects included, which makes an invitation, then creates the sub-project "w" under Home, then Bob accepts
- **THEN** Bob is a member of Home, x, y and y / z, and w stays private to Alice

#### Scenario: A project cannot be put under one its author cannot see
- **WHEN** Bob, an admin of Alice's project "x", sets x's parent to Alice's private project "Diary", or to a shared project he is not a member of
- **THEN** the op is refused with `forbidden`, x keeps its parent, and Alice sharing Diary with its sub-projects does not reach x

#### Scenario: More than 200 sub-projects
- **WHEN** Alice shares Home, which has 202 sub-projects, with its sub-projects included
- **THEN** the first 200 in walk order are shared, and the last two are reported as skipped with `limit` and stay as they were

#### Scenario: Anonymous or non-member request
- **WHEN** a request without credentials posts `subprojects: true` to the members route, and an authenticated non-member of Home does the same
- **THEN** the first gets 401 `unauthorized`, the second 404 `not_found`, and no project changes

#### Scenario: Editor tries to share the tree
- **WHEN** an editor of Home posts to its members route with `subprojects: true`
- **THEN** the response is 403 `forbidden` and no grant is written on Home or on any sub-project

### Requirement: Including sub-projects in the share dialog
When the project has sub-projects the actor may share, the share dialog SHALL offer "Include sub-projects (N)" beside adding a person or a group, on by default, with N counted from the device's local data by the rule above. When the project has such sub-projects, the Remove confirmation SHALL offer "Also remove from sub-projects (N)". After the change the dialog SHALL say how many sub-projects were reached, SHALL name them, and SHALL name any that were skipped. Without such sub-projects the dialog SHALL look as it does without this option. Both checkboxes SHALL be reachable with the keyboard, and like every sharing action they SHALL be disabled offline.

#### Scenario: Project without sub-projects
- **WHEN** the owner opens the share dialog of a project with no sub-projects
- **THEN** the dialog shows no sub-project checkbox

#### Scenario: Keyboard
- **WHEN** the owner of "Home", which has two sub-projects, tabs through the add row of the share dialog
- **THEN** focus reaches "Include sub-projects (2)", Space toggles it, and Enter on Add shares Home with or without x and y accordingly
