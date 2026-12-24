## ADDED Requirements

### Requirement: The whole vault in the plugin
The plugin's Folder sync SHALL offer **The whole vault: folders become projects** beside the folders. Turning it on SHALL first show what it would do, from a dry run that sends nothing and writes nothing: how many task lines become tasks, how many folders become projects and how many notes get ids, with the note that only task lines change and that each note is copied to `.opentodo/backup` before its first change; only **Sync the whole vault** SHALL turn it on. It SHALL sync by the rules of the whole vault, with the same triggers, ownership and encryption rules as a folder. When a sync would trash more than 20 tasks, the settings tab SHALL say how many task lines are gone and that nothing was changed, and **Move them to the Trash** SHALL run that sync once; nothing else SHALL trash them.

#### Scenario: Preview first
- **WHEN** the person picks the whole vault and **Turn on**
- **THEN** a dialog shows the counts while no note has changed yet, and **Sync the whole vault** adds the ids

#### Scenario: Trash brake
- **WHEN** 25 task lines are deleted at once
- **THEN** the status says 25 task lines are gone and nothing was changed, and **Move them to the Trash** trashes the 25 tasks
