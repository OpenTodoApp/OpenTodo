# Proposal

## Why

The maintainer had a task due tomorrow (and repeating monthly) with three undated subtasks, and found the three subtasks in Anytime. A parent with a time gives its steps that time: a subtask with no date of its own is done when its parent is, not "whenever there is time". `anytime-follows-parent` held subtasks back only while a task above was not available now (Someday, a later start, a later sector, blocked) and deliberately ignored a parent's do-on date and deadline. That leaves the same steps in two places: under the parent in Today or Upcoming, and alone in Anytime.

## What Changes

- **Anytime follows any plan of the parent.** An open subtask SHALL be out of Anytime while its parent, or any open task above it, is out of Anytime by its own plan (a do-on date, a deadline, a start of any day including today and earlier, Someday, or a time sector of any period) or is blocked. Said simply: an undated subtask is in Anytime only while every open task above it is undated and unblocked.
- **A deadline counts.** A parent with only a deadline is in Today and Upcoming by that deadline, never in Anytime, and the deadline is the day the whole task, steps included, must be done by. Leaving its steps in Anytime would hide that they have a deadline.
- **Nothing is written.** The subtasks keep their own fields; one with its own date is listed by it as before. The rule stays derived on each device from synced rows, offline too.
- **Today and Upcoming do not change.** They keep deciding per task: the parent is listed on its day with its subtask progress; with Nest subtasks on, Today already shows its undated subtasks under it (`subtasks` "Flat display in cross-project and date views"). No second copy of a subtask is added anywhere.
- **The same rule everywhere Anytime is read**, as before: the app's Anytime list (web and native screens), the on-device assistant, the agent tools' `anytime` view and `ot list --anytime`, pinned by `web/src/lib/heldBack.vectors.json`.

Not **BREAKING**: no op field, route, setting or environment variable.

## Out of scope

Writing dates into subtasks. Listing undated subtasks as their own rows in Today or Upcoming. A setting to turn the rule off. The sidebar counts (Anytime has none).

ROADMAP item advanced: none (an enhancement after the maintainer's feedback).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `subtasks`: "Subtasks follow their parent in Anytime" follows a parent's do-on date, deadline, any start and any sector.
- `mcp-server`: the `anytime` view follows the same rule.
