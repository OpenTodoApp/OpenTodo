## ADDED Requirements

### Requirement: Tracked time over the estimate
When a task's tracked total (the one its row chip shows, the current occurrence's for a repeating task) is greater than its estimate, the tracked figure SHALL take the danger tone: in the row chip only the tracked figure of `tracked / estimate`, and on the task panel's How line the tracked part. The clock icon, the slash and the estimate SHALL keep their usual tone, and a total equal to the estimate, or a task without an estimate, SHALL show no warning. In a list where a row shows tracked time, the estimate column SHALL be wide enough for the whole pair (`1h 20m / 2h`), on every row of the list so the columns stay aligned. While Time tracking is on and the task has entries, the task page's Estimate row SHALL read `tracked / estimate` with the same tone and SHALL still open the estimate editor; without entries it SHALL read the estimate alone. The figures and the tone SHALL follow a running entry, a new, edited or deleted entry and a new estimate without a reload. Nothing SHALL be stored or sent: they are computed on the device from the entries it holds, work offline and follow synced entries and estimates.

#### Scenario: Over the estimate in the list
- **WHEN** a task estimated at 5 minutes has entries of 10 and 12 minutes
- **THEN** its row chip reads `22m / 5m` with only `22m` in the danger tone

#### Scenario: At the estimate
- **WHEN** the estimate of that task becomes 22 minutes
- **THEN** its row chip reads `22m / 22m` in the usual tone, and the panel's "22m tracked" part is in the usual tone

#### Scenario: The task page
- **WHEN** the user opens that task, estimated at 5 minutes, on its page
- **THEN** the Estimate row reads `22m / 5m` with only `22m` in the danger tone, and activating it opens the estimate editor

#### Scenario: Nothing tracked
- **WHEN** a task estimated at 5 minutes has no entries
- **THEN** its row chip and the page's Estimate row read `5m`
