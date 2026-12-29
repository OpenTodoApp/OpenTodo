# Design

## D1. Who is the same person

In this order, each contact for at most one person:

1. The same name (whatever its case, accents and order) and a number or email in common. Two cards of one person, as address books often hold, are both theirs.
2. The same name alone, when one contact and one person not yet recognised have it. This is the person whose only number changed. It can also be somebody else of that name, so this contact can still be added as another person.
3. A number or email in common and names that fit (`alike` of people-merge: the same first name, or one name within the other; or the contact's name is their nickname), when that points to one person only. This is the person who changed surname. A family's landline points nobody to somebody else.

Numbers are compared by their last nine digits, as when finding duplicates. Card ids are not used: Google writes none, and others change theirs with an export.

## D2. What changed

A list of changes, each with a field, a label, what stood there and what the contact says:

- **Ways to reach them.** One the person does not have is added. It takes the place of a saved one only when, of that kind and label, exactly one is missing from their contacts and exactly one is new: "mobile 333…" became "mobile 340…". Everything else the person has stays without a word, since the user may have typed it here.
- **Name and nickname** when the contact's differ, and the contact has one. A contact's name that is their nickname here is no change.
- **Birthday** when there is none, on another day, or now with its year.
- **About** (the contact's title and company): fills an empty one, takes the place of a single line, and goes below a longer text, which the user wrote.
- **To remember** only when it is empty.

Taking a change over makes it disappear from the next import. The twins `contactChanges.ts` and `internal/persons/changes.go` read the same cases.

## D3. The import

People with changes come first under "What changed": their name, and one checkbox per change. Everyone else follows: who is new, then who is already here with nothing new, who cannot be chosen, as that would add them twice. **Add as another person** moves a contact known by name alone to the new ones. "Choose all" stands in each part for itself, so adding everybody never changes somebody. One Undo takes back all of it. The dialog, its checkboxes and its groups are those it has, so no proposal was drawn.

## D4. The terminal

`ot people contacts` prints the changes and `--json` lists them; `--update` takes them over for who matches the text, or with `--all` for everybody. It goes with `--add`. Like `--add`, it is refused for an encrypted account.
