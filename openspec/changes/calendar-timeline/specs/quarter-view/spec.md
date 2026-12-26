## MODIFIED Requirements

### Requirement: Quarter mode
The client SHALL provide a Quarter mode of the Calendar destination, between Month and Plan in the `Day | 3 days | Week | Month | Quarter | Plan` range switch and reachable from `/quarter[/YYYY-MM-DD]`, from `g` then `q`, from the command palette and from the sidebar's Calendar item when Quarter was the last mode used on the device. Below 768 px, where the range switch is one menu named after the current view, Quarter SHALL be one of its items. It SHALL show the three calendar months of the quarter containing the anchor date (January–March, April–June, July–September or October–December; today when the address carries no date), titled `Q<n> <year>`. Switching to or from Quarter SHALL keep the anchor date, as the other modes do. The view SHALL render from local data and work offline.

#### Scenario: Open a quarter
- **WHEN** the user is on 18 November 2026 in Month and chooses Quarter
- **THEN** the Quarter view opens with October, November and December 2026, titled "Q4 2026", and the focused day stays the 18th

#### Scenario: On a phone
- **WHEN** the Calendar is opened at a width below 768 px and the user opens the view menu
- **THEN** it lists Day, 3 days, Week, Month, Quarter and Plan, and the header keeps its one row beside Previous, Today and Next

#### Scenario: Quarter boundary
- **WHEN** the address is `/quarter/2027-01-31`
- **THEN** the view shows January, February and March 2027, titled "Q1 2027", even though the anchor is near the end of January

#### Scenario: Reached by keyboard and remembered
- **WHEN** the user presses `g` then `q` and later opens `/calendar` on the same device
- **THEN** Quarter opens both times, while another device signed into the same account still opens its own last-used mode

#### Scenario: Offline
- **WHEN** the installed app is offline and the user opens `/quarter`
- **THEN** the three months render from local tasks, projects and calendar feeds, with no network request required
