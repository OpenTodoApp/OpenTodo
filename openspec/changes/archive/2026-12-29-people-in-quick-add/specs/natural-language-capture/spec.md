## MODIFIED Requirements

### Requirement: Assignee token
In every quick add (the list's line, a section's add row, the phone's sheet, the command bar's Add mode and each line of a multi-line paste), a whitespace-separated token of `&` followed by letters, digits, `.`, `_`, `-` or `'` (a trailing comma dropped) SHALL name the task's assignee among the members of its target project: the line's `#project`, else the project the field adds to. A member SHALL answer to their whole name without spaces, its first word and the part of their email before `@`, ignoring case and accents; one exact match SHALL win, else one prefix match. The first `&` token that names a member SHALL set the assignee, be removed from the title and be previewed as a dismissible chip reading the member's name; every other `&` token SHALL stay in the title. Without a target project, or when the target is not shared, `&` tokens SHALL stay in the title with no chip, unless one names someone in People (people "Name someone while adding a task"). In a shared target, a token that names several members SHALL stay in the title with a grey chip that says so without naming anyone; one that names nobody SHALL do the same unless it names someone in People. Only members of projects the field offers SHALL ever be matched, so a name from another workspace never resolves. A `&` alone or inside a word SHALL be text. Dismissal and double quotes SHALL apply as to every token. Typing `&` SHALL list the target project's members, narrowed as typed, while it has any, then the user's people, with no Create entry; picking one SHALL insert a token that names exactly that member. The command bar SHALL show an Assignee row when the line sets one. The assignee SHALL be written as the task's `assignee_id` in the task's creating batch, offline included, and the server's membership check SHALL apply as to any assignment. Parsing SHALL be deterministic and offline, and the web and server parsers SHALL agree through the shared vectors, which name no people.

#### Scenario: Assign while adding
- **WHEN** the user is in the shared project "Flat", whose members include Vanessa Rossi, and enters `Take out the bins tomorrow &vanessa`
- **THEN** the task "Take out the bins" is due tomorrow and assigned to Vanessa Rossi, and the preview showed a chip reading "Vanessa Rossi"

#### Scenario: The line's project decides
- **WHEN** the user is in the shared project "Office", whose members include Vanessa Bianchi, and enters `#flat Water plants &vanessa`
- **THEN** the task goes to "Flat" assigned to Vanessa Rossi, and `&vanessa #flat` gives the same task

#### Scenario: Prefix, first name and email name
- **WHEN** "Flat" has Sam Lee (sam's email starts with `sl@`) and Samira Haddad, and the user enters `Bins &sam`, `Bins &sl` or `Bins &samira`
- **THEN** the first two assign Sam Lee and the third Samira Haddad, while `Bins &sa` assigns nobody, keeps `&sa` in the title and shows "2 members match “sa”"

#### Scenario: Nobody else to assign
- **WHEN** the user, with nobody named Vanessa in People, enters `Bins &vanessa` in the Inbox, in Today without a `#project`, or in a project that is not shared
- **THEN** the title is `Bins &vanessa`, nobody is assigned and no chip is shown

#### Scenario: Another project's member
- **WHEN** Vanessa Bianchi is a member of "Office" only and the user enters `Call &bianchi` in "Flat"
- **THEN** nobody is assigned, the title keeps `&bianchi` and the grey chip says no member matches

#### Scenario: Not a token
- **WHEN** the user enters `Fish & chips for R&D` in "Flat"
- **THEN** the title is unchanged and no chip is shown

#### Scenario: Suggestions
- **WHEN** the user types `Bins &va` in "Flat"
- **THEN** a list under the field offers Vanessa Rossi, and Enter turns the line into `Bins &Vanessa ` with her chip

#### Scenario: Offline
- **WHEN** the device is offline and the user enters `Bins &vanessa` in "Flat"
- **THEN** the task appears assigned to Vanessa at once, survives a reload, and uploads with its assignee in the next successful sync

#### Scenario: Same in both parsers
- **WHEN** an assignee line of the shared vectors is parsed by the web and the server parsers with the same members
- **THEN** both give the same title and assignee
