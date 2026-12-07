## ADDED Requirements

### Requirement: Workspace token
In every quick add (the list's line, a section's add row, the phone's sheet, the command bar's Add mode and each line of a multi-line paste), on an account with two or more workspaces, a whitespace-separated token of `%` followed by letters, digits, `.`, `_`, `-` or `'`, starting with a letter or digit (a trailing comma or semicolon dropped), SHALL name one of the account's workspaces. Names SHALL be compared folded like project names (case, accents, spaces, `-` and `_` ignored): an exact match first, and among several workspaces with exactly that name the first in the switcher's order (the default workspace, then by name, then by id); otherwise one prefix match. The first `%` token that names a workspace SHALL set the task's workspace, be removed from the title and be previewed as a dismissible chip with the workspace's mark and name; every other `%` token SHALL stay in the title. A token that names no workspace, or several by prefix, SHALL stay in the title with a grey chip that says so. With one workspace, `%` tokens SHALL be text with no chip. A `%` alone, inside a word (`50%`), inside double quotes or inside a link SHALL be text. Dismissal SHALL apply as to every token.

When a `%` token names a workspace, the line's `#project` SHALL resolve among that workspace's projects whichever comes first on the line, and the task SHALL go to that project; without a `#project` the task SHALL stay in the project the field adds to when that project is in the named workspace, and otherwise go to the named workspace's Inbox. A `#name` that names no project of the named workspace SHALL stay in the title with a grey chip naming the workspace, and the task SHALL go to that workspace's Inbox. `@label` tokens SHALL resolve among the named workspace's labels, and `&name` among the members of the task's target project as before. Without a `%` token every token SHALL resolve as before.

Typing `%` SHALL list the account's workspaces with their mark, narrowed as typed, with no Create entry; picking one SHALL insert a token that names it. After a `%` token, `#` suggestions SHALL list the named workspace's projects. The command bar SHALL show a Workspace row when the line sets one. The token SHALL NOT be read while editing a title or in a subtask line, where it stays text. Parsing SHALL be deterministic and offline, the sigil SHALL need no vocabulary in any language, and the web and server parsers SHALL agree through the shared vectors.

#### Scenario: Into another workspace's Inbox
- **WHEN** the device is in "Personal" with workspaces "Personal" and "Work", and the user adds `Draft the agenda tomorrow %work` from Personal's Inbox
- **THEN** the task "Draft the agenda" is due tomorrow, has no project, and is listed in Work's Inbox and in no view of Personal

#### Scenario: With a project of that workspace, in either order
- **WHEN** Work has a project "Website", Personal has none, and the user adds `Fix footer %Work #web` or `Fix footer #web %Work` in Personal
- **THEN** in both cases the task "Fix footer" is in Work's "Website"

#### Scenario: A project of another workspace
- **WHEN** "Garden" exists only in Personal and the user adds `Order seeds %Work #Garden`
- **THEN** the preview shows the Work chip and a grey chip reading that no project "Garden" is in Work, and the task "Order seeds #Garden" goes to Work's Inbox

#### Scenario: The field's own project agrees
- **WHEN** the user adds `Update copy %work` in the quick add of Work's project "Website"
- **THEN** the task is in "Website" and the preview shows the Work chip

#### Scenario: The field's project is elsewhere
- **WHEN** the user adds `Call the client %work` in the quick add of Personal's project "Garden"
- **THEN** the task goes to Work's Inbox

#### Scenario: Labels follow the workspace
- **WHEN** Work has the label "call", Personal has a label "call" too, and the user adds `Ring Sam %work @call @urgent` in Personal, where Work has no label "urgent"
- **THEN** the task carries Work's "call" and a new label "urgent" created in Work, in the same batch, offline too

#### Scenario: Prefix and ambiguity
- **WHEN** the workspaces are "Personal", "Family" and "Freelance", and the user types `%fa`, then `%f`
- **THEN** `%fa` names Family, and `%f` stays in the title with a grey chip reading that 2 workspaces match

#### Scenario: One workspace
- **WHEN** the account has only its default workspace and the user adds `Pay 50% upfront %personal`
- **THEN** the title is `Pay 50% upfront %personal` and no chip is shown

#### Scenario: Percent in text
- **WHEN** the account has workspaces "Personal" and "Work" and the user adds `Ask for 10% off "%work" https://example.com/a%20b`
- **THEN** no workspace is set and the `%` text stays as typed (the quotes and the link follow their own rules)

#### Scenario: First match only
- **WHEN** the user adds `Plan %work %personal`
- **THEN** the task goes to Work's Inbox and the title is `Plan %personal`

#### Scenario: Dismiss the chip
- **WHEN** the user types `Fix footer %work #web` in Personal and dismisses the Work chip
- **THEN** `%work` stays in the title, `#web` resolves among Personal's projects again, and the task goes where it would without the token

#### Scenario: Suggestions
- **WHEN** the user types `%`
- **THEN** a list of the account's workspaces opens with their marks and no Create entry, and picking Work writes `%Work ` into the line

#### Scenario: All workspaces
- **WHEN** the device is in All workspaces and the user adds `Book flights %family`
- **THEN** the task goes to Family's Inbox instead of the default workspace's Inbox

#### Scenario: Title edit keeps it as text
- **WHEN** the user edits a task's title in the task panel to `Draft the agenda %work`
- **THEN** the title is saved as typed and the task stays where it was

#### Scenario: Same in both parsers
- **WHEN** every case of the shared quick-add vectors that lists workspaces is parsed by the web and by the server parser
- **THEN** both give the same title, workspace, project and chips
