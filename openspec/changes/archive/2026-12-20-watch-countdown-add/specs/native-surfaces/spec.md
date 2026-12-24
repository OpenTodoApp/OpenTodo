## MODIFIED Requirements

### Requirement: The watch complication as a dial
The Apple Watch SHALL offer two complications. **Today**: in a round slot one number in a ring, the minutes to the next task with a time while it is less than an hour away (the ring closing as it nears), otherwise the number of tasks left today with the ring at the share done, and a tick once nothing is left; no hands and no words in that slot. Rectangular (the minutes to the next task, its title and the line of the day), inline (the minutes and the title) and corner (the minutes) stay as before. The times SHALL come from the phone with the rows the watch already receives. **Add task** (round and corner): a + that opens the watch app on a new task, taken by dictation, scribble or keyboard and sent to the phone as the watch's own + sends it. The complications SHALL never sync or call the server, and while the phone's account is locked Today SHALL show today's count without any title.

#### Scenario: The next task on the wrist
- **WHEN** the next task "Send the invoice" is at 11:00 and it is 10:41
- **THEN** the rectangular complication shows "in 19 min", "Send the invoice" and the line of the day with the 11:00 dot filled
- **AND** the round complication shows `19′` with its ring about two thirds closed

#### Scenario: No task within the hour
- **WHEN** three tasks are left today and none has a time in the next hour
- **THEN** the round complication shows `3` in the day's ring

#### Scenario: Add by voice
- **WHEN** the person taps the Add task complication, then the button, and says "Call Marco tomorrow at 9"
- **THEN** the phone adds the task as quick add reads it, due tomorrow at 09:00, also when the watch was not reachable at that moment (the request waits and is applied once)

#### Scenario: Locked
- **WHEN** the phone's encrypted account is locked
- **THEN** the complication shows today's count and no title
