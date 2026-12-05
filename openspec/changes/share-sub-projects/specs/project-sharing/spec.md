## ADDED Requirements

### Requirement: Sharing a project with its sub-projects
Adding a member or granting a group on a project SHALL optionally include its sub-projects, and removing a member or a group grant SHALL optionally include them too. The sub-projects included SHALL be the live projects below the project at any depth that the actor can see (their own, and the shared projects they are a member of) and on which the actor may make the same change under the role rules. A sub-project another account keeps private SHALL never be changed, counted or named to the actor. An unshared sub-project the actor owns SHALL be shared as part of the change. The project and every included sub-project SHALL change in one transaction, each authorized as if the change were made on it alone. An included add SHALL never lower a role a person already holds on a sub-project. An included remove SHALL remove only that person's direct grant or that group's grant, never the owner, and access through another group SHALL stay. Each sub-project SHALL remain a separately shared project afterwards. A sub-project created or moved under the project later SHALL stay private until shared. The routes `POST /api/v1/projects/{id}/members`, `POST /api/v1/projects/{id}/grants`, `DELETE /api/v1/projects/{id}/members/{userId}` and `DELETE /api/v1/projects/{id}/grants/{groupId}` SHALL take `subprojects` (a boolean in the body, or a query parameter on the deletes) and SHALL answer, beside their usual result, the sub-projects that changed and those skipped with a reason (`forbidden`, `already_member`, `not_in_workspace`, `project_id_conflict`, `encrypted` or `owner_must_transfer`); a removal that includes sub-projects SHALL answer 200 with them instead of 204. A refused sub-project SHALL stay exactly as it was. An invitation created by such an add SHALL apply the same rule on acceptance, with the inviter's rights at that moment. Sharing changes membership, never data, so it needs a connection, writes no operation, and every device of every affected person converges on its next sync, as with any membership change.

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

#### Scenario: Anonymous or non-member request
- **WHEN** a request without credentials posts `subprojects: true` to the members route, and an authenticated non-member of Home does the same
- **THEN** the first gets 401 `unauthorized`, the second 404 `not_found`, and no project changes

#### Scenario: Editor tries to share the tree
- **WHEN** an editor of Home posts to its members route with `subprojects: true`
- **THEN** the response is 403 `forbidden` and no grant is written on Home or on any sub-project

### Requirement: Including sub-projects in the share dialog
When the project has sub-projects the actor may share, the share dialog SHALL offer "Include sub-projects (N)" beside adding a person or a group, on by default, with N counted from the device's local data by the rule above. When the project has such sub-projects, the Remove confirmation SHALL offer "Also remove from sub-projects (N)". After the change the dialog SHALL say how many sub-projects were reached and SHALL name any that were skipped. Without such sub-projects the dialog SHALL look as it does without this option. Both checkboxes SHALL be reachable with the keyboard, and like every sharing action they SHALL be disabled offline.

#### Scenario: Project without sub-projects
- **WHEN** the owner opens the share dialog of a project with no sub-projects
- **THEN** the dialog shows no sub-project checkbox

#### Scenario: Keyboard
- **WHEN** the owner of "Home", which has two sub-projects, tabs through the add row of the share dialog
- **THEN** focus reaches "Include sub-projects (2)", Space toggles it, and Enter on Add shares Home with or without x and y accordingly
