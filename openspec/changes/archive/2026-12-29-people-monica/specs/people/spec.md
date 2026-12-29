## ADDED Requirements

### Requirement: Import from Monica
**Import contacts** SHALL read the JSON export of Monica 4 and of the Monica after it, of at most 250 MB and 5,000 people, on the device, through the same choice as the export of OpenTodo People, recognising which file it is. It SHALL store, for each person chosen: name, nickname, ways, about, notes and gifts given or received as what to remember, gift ideas, birthday, yearly reminders as dates, the city they live in, and as details how you met, gender, food, pets, other accounts and any other field; tags, groups and categories as circles; how often to stay in touch as a rhythm of their own; ties; whether they are a favourite, archived or have died; and as the last day in touch the latest of what Monica recorded, never a day to come. Open tasks, and reminders with another rhythm or a day to come, SHALL become tasks under **To do** with their day and repetition, topics to bring up tasks under **To talk about**, and money that is not settled tasks under **Lent** or **Borrowed**. The contact that is the user SHALL be left out. When the file holds a journal, activities, calls, conversations, life events, photos or documents, the dialog SHALL say that they are not brought, and it SHALL name the people whose texts are longer than fits. Undo, a second import and values that cannot be read SHALL behave as for the export of OpenTodo People.

#### Scenario: Move from Monica
- **WHEN** the user imports an export of Monica 4 in which Marta owes them 20 EUR, is Elio's stepmother and has the tag "Choir"
- **THEN** "20.00 EUR" is under Lent on her page, Elio is her stepchild and she his stepparent, and she is in the circle Choir

#### Scenario: A reminder every two months
- **WHEN** the file holds a reminder "Call her" every two months since November
- **THEN** a task "Call her" repeats every two months, due on its next day from today

#### Scenario: Calls and activities
- **WHEN** the file holds a call on 2 December 2026 and an activity in November
- **THEN** the person was last in touch on 2 December 2026, and the dialog said that calls and activities are not brought

## MODIFIED Requirements

### Requirement: More kinds of tie
Beside the kinds of **Ties**, `spouse`, `ex`, `cousin` and `housemate` SHALL be known words that read the same from both sides, and `grandparent` and `grandchild`, `stepparent` and `stepchild`, `godparent` and `godchild`, `auntuncle` and `niecenephew`, `mentor` and `mentee` SHALL turn over, in the app, the API, the CLI and the people tools, each translated in the app's languages.

#### Scenario: Grandmother
- **WHEN** the user says that Ada is Leo's grandparent
- **THEN** Ada's page shows Leo as her grandchild
