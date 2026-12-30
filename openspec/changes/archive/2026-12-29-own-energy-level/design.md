# Design: own-energy-level

## D1. One more stored value

`task.energy` accepts `minimal` beside `deep`, `medium`, `low` and `""`. The name is never stored on the task, so on a shared task each person reads their own word and a filter means the same for everyone. The value stays plaintext like the others (task-energy D2): it says only that the task is in the lowest level.

A client from before this change reads an unknown value as none and does not rewrite it (task-energy D1), so an older device shows no energy on such a task and loses nothing.

## D2. The name is what turns it on

`user_prefs.energy_own` (string, default `""`, `Content: true`) is the person's name for it: one line, trimmed, at most 24 characters like a priority's name. Empty means the level is not offered: no second switch, and accounts that never name it see no change. Emptying the name leaves tasks as they are; where a task has the level it reads "Minimal", with Clear and the other levels.

It is content (what someone calls their worst days can be about their health), so it is encrypted with end-to-end encryption. On a locked device, or where the value cannot be decrypted, the level reads "Minimal" and the settings row is not shown, so ciphertext is neither displayed nor overwritten. The server's quick add never matches ciphertext: it treats an encrypted name as none, and `~minimal` still works.

It is one field, last writer wins, written offline through the op log.

## D3. Quick add

The order is: a start of `deep`, `medium` or `low`; then a start of `minimal` from `~mi` (since `~m` is Medium); then the name or a start of it, folded like a project's name (case, accents, spaces). The fixed levels win, so naming the level "Lowest" never changes what `~low` or `~l` means; its suggestion then inserts `~minimal`. A token is still only `~` and letters or digits up to a space, and what matches nothing stays in the title. Both parsers share the vectors.

## D4. Rejected

- **Renaming all levels.** Four free names (as for priorities) add three fields nobody asked for, and make `~deep` and the docs mean different things on each account.
- **Any number of levels.** A list of levels needs ids, an order, merging and a manager screen, for one request that needs one more.
- **A label.** Works today, but a task then has two places that say how much energy it takes.

## Interface budget

Settings → Features gains one row, only while Energy levels is on; it earns its place because naming is the feature and there is no other control. The energy choices gain one entry only for people who named it. No new screen, dialog, header action or row property.

## Security

No new route, token scope or outbound request. The server validates the value against the fixed list. The name is written only to the person's own preferences, which other members never receive.
