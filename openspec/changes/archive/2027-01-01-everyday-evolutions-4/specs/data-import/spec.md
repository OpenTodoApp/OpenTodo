## ADDED Requirements

### Requirement: Loop Habit Tracker habits
The import SHALL read Loop Habit Tracker's CSV export, a ZIP with `Habits.csv` and a folder of `Checkmarks.csv` per habit, as the `loop-habits` format, recognised without choosing it. Each habit SHALL become a habit with its description, its frequency as a rule or a target per week or month, its amount and unit when measurable, graduated when archived. Done days SHALL become check-ins, skipped days skips, measurable days their amounts, and notes the day's note; days marked not done or automatic SHALL bring nothing, and a note on such a day SHALL be named in the preview, as SHALL a frequency or a goal that cannot be kept. A habit already imported from Loop SHALL be skipped. The file SHALL be read within the import's limits, with no outside program or request.

#### Scenario: A Loop export
- **WHEN** the person imports Loop's export with a habit done twice and skipped once
- **THEN** the habit has two done days and one skipped day, and importing again skips it
