# Design

## Context

- `task.waiting_on` and `waiting_since` hold a typed name on a task (`people-outside-the-app`). Members of a shared project see that name.
- Goals is the closest precedent: personal entities in the op log, a preference that is off by default, a sidebar space, a lazily loaded screen.
- OpenTodo People computes on its server, from SQL. OpenTodo computes on the device, offline and on encrypted data. Its rules, wording and test cases carry over; its code does not.

## Goals / Non-Goals

**Goals:** one page that answers "what is open with Marco", offline and encrypted; no new property on a task; nothing for people who leave it off.

**Non-Goals:** a contact manager, sales vocabulary, scores or streaks, shared people.

## Decisions

### D1. Two additive personal entities

- `person`: `name`, `nickname`, `about`, `ways` (a JSON list of `{kind, label, value}` for phone, email, address and link) and `remember` (all content), `pinned`, `private`, `position`, `created_at`, `deleted_at`.
- `person_link`: `person_id`, `task_id`, `role` (`waiting`, `talk` or `about`), `name` (the name a waiting task held when it was linked; content), `created_at`, `deleted_at`. Its id is `NameID("person-link", person_id:task_id)`, so two devices linking the same pair converge to one row.
- `user_prefs.people`: `"on"`, anything else reads as off and is kept.

`ways` is one last-writer-wins value: two devices editing one person's numbers offline at once keep the later list. Rejected: a row per number, which multiplies rows for a rare conflict.

A link is its own personal row, not a field of the task, because a task of a shared project is visible to its members and a private person's id must not be. Rejected: `task.person_ids`.

### D2. The typed name stays the truth of waiting

Picking a saved person writes `waiting_on` and `waiting_since` as today, and a `waiting` link in the same undo step. The link keeps the name it was made with and counts only while the task waits on that name; clearing or changing the wait, also from a client that knows nothing of people, ends it, and renaming the person does not. A task that waits on a name without a link is matched to the one person with that name or nickname, ignoring case; two matches match nobody. Renaming a person never rewrites tasks.

### D3. Three groups, from tasks

- **Waiting on**: tasks waiting on them (D2).
- **To talk about**: open tasks linked as `talk`.
- **To do**: open tasks linked as `about`.

Adding in a group creates a task in the Inbox with that link. A task's menu links it to a person (**Person…**, shown while People is on); on a person's page the same menu moves the task to another group or takes it off. Completing is completing the task.

### D4. Privacy

People are other people's data. `private` keeps a person out of every AI app's answers (D8). Over REST a `read` or `agent` token, which AI tools hold, reaches no person at all, over REST or in an export, as with what the assistant remembers. A token limited to workspaces never reaches people, as with places and goals. A saved person's name enters a shared project only when the user picks them on one of its tasks, exactly as a typed name does now. A task that changes sharing scope is a copy under a new id, so the move rewrites its links in the same batch.

### D5. vCard on the device

The file is read in the browser, so import works for encrypted accounts and the server never sees who was left out. Limits: 50 MB, because an address book exports its photos in the file, and 5,000 cards; photos are skipped in this step. Nobody is chosen at the start.

### D6. The page: alternatives

Drawn in the workbench as `Proposals/people` (deleted once built):

- **A · One column**: what is open first, then about, to remember and together.
- **B · Details beside**: the same, with About and To remember in a panel beside it, as an open note has; on a phone, Open and Details switch.
- **C · List beside**: the list of people beside the person, as an address book; on a phone, the list, then the person.

"In a task" and "In a meeting" are the same in all three. "Together", dates and the meeting belong to later steps and are drawn so the page has room for them.

Choice: **B**, by the maintainer on 2026-12-27. A buries who the person is under a long list; C is an address book, a second list beside the first.

The maintainer also asked, on 2026-12-28, for the space to be as rich as the standalone People, with a character of its own, while the rest of OpenTodo stays calm. So a person's page opens with their face over a band in their own colour, and All people starts with the faces of those pinned. Orbit, places, the diary and custom fields come as changes of their own.

Patterns used: Combobox for choosing a person, Settings rows for the switch, group headers for the three groups.

### D8. API, terminal and AI apps come with each step

The maintainer asked for every step to bring its API, `ot` and MCP. REST and `ot people` are the user's own access and need a full token. AI apps are somebody else's software, so they get tools behind a switch of their own, off by default: `user_agent_access.allow_people`, beside `allow_writes`, server state that no assistant can change. It is not a new token scope: a scope is chosen once per token, while this can be taken back at once for every app. `undo_write` follows the same rule: it takes back a write on a person, or on a link to one, only while the switch is on and that person is neither hidden nor deleted. What the switch does not cover is a task's own `waiting_on`: it is text on the task, typed or picked, that every reader of the task gets, so a hidden person's name still shows there. The in-app assistant and agent accounts stay out until a change of their own asks for them.

`internal/persons` is the Go twin of `web/src/lib/persons.ts`; both read `persons.vectors.json`.

## Data model

Additive only: two entities and one preference. SQLite and Dexie projections, export, restore and encryption coverage follow the Goals entities.

## Interface budget

No primary destination, no task property and no new chrome row in lists. The page has one header row and at most three scroll regions. The space switch gains an icon only for those who turn People on; with every space on it holds five.

## Size

No dependency. The space, the page and the import load on first use; the entry chunk grows by the switch's entry and the preference.

## Risks

- **"People" is also the Settings section of a server's users.** The two are never on one screen; renaming that section to Users is the maintainer's choice.
- **Large address books** sync to every device. Import asks who comes across, and 2,000 people are measured before the step ships.
