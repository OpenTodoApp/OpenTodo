# People you no longer see, and people who have died

## Why

Somebody from an old job crowds the list, and somebody who has died still has a birthday in Today. Deleting them loses what was kept. The maintainer chose this on 2026-12-28 as one of six things worth taking from Monica.

## What Changes

- **Archive** in a person's menu takes them out of the lists, Orbit, Today and the pickers, with everything kept. **Archived** at the end of Everyone holds them, and **Unarchive** brings them back.
- **Died** in a person's form takes a day, a year or nothing. Their days no longer come round and nothing asks to hear from them; they stay in the list.
- The same in the API, `ot people archive`, `ot people --archived`, `ot people edit --died`, and for AI apps.
- The import from OpenTodo People keeps who was archived or has died as such.

## Impact

- Spec: `people`.
- Two additive fields on `person`: `archived`, and `died_on`, which is content and encrypted.
