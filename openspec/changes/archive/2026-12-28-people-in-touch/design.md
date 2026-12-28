# Design

## D1. Data

Additive fields on `person`:

| Field | Kind | Content |
| --- | --- | --- |
| `dates` | list of `{kind, label, date}`, at most 20 | yes |
| `gifts` | text | yes |
| `circle_ids` | list of ids | no |
| `heard_on` | day or null | no |
| `quiet_until` | day or null | no |

A date is `YYYY-MM-DD`, or `--MM-DD` when the year is not known. `kind` is `birthday` or `other`; an `other` one needs a label. The list is one value, like `ways`.

`circle` is a new personal entity: `name` (content, checked like a person's), `color`, `every` (days, 0 for no rhythm), `position`, `created_at`, `deleted_at`. Who is in a circle is stored on the person, so deleting a circle writes one row and an id without a live circle is ignored.

`heard_on` and `quiet_until` stay readable to the server on an encrypted account, like due dates: they say when, not who.

## D2. The rules, once in Go and once in TypeScript

`internal/persons/touch.go` and `web/src/lib/touch.ts` read the same cases in `persons.vectors.json`.

- A person's rhythm is the shortest `every` among their live circles.
- Counted from `heard_on`, or from the day they were added, a person is due once that many days have passed and `quiet_until` is not ahead. A new person is therefore never due at once.
- The order is how many times over the rhythm is, so nine days in a weekly circle come before 31 in a monthly one.
- A date comes round every year; 29 February is on the 28th in other years. The number of years is given when the year is known and past.

A past meeting does not count as having heard from someone: calendars differ per device, so two devices would disagree, and a meeting with ten guests is not hearing from ten people.

## D3. Privacy

Circles follow the people: personal, not in what `read` and `agent` tokens get, and in the export of a full token or session. The AI tools return dates, gift ideas and circle names as untrusted text. A circle with nobody they may see in it is in no answer, an empty one included: the person who left it may have been hidden.

## D4. Screens

Drawn in `Proposals/people-in-touch`.

- Today, three drawings: **A** pills above the tasks, **B** a group under them, **C** names in the day's sentence.
- **D** a person's Details: In touch, Circles, Dates, Gift ideas, in that order, each only when it has something.
- **E** People by circle, chosen with a switch beside Everyone; a circle is a card in its own colour.

"Not now" hides a person for a week. The code loads after the first paint, and only while People is on.
