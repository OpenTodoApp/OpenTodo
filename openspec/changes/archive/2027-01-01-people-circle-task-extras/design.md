## D1 In touch after a completion

`completeWithUndo` asks `personToHearFrom(task)`: the one person linked to the task (any role), not archived or dead, with no day in their history today. Then the completion toast keeps Undo and adds **In touch today** for the tip's longer time; choosing it writes the day as the person's page does (`heardFrom`), with its own Undo. More than one person, or People off: the plain toast. Never automatic: a task done is not always a contact.

## D2 Call and email on the With line

With one person the line ends in a phone and a mail button, links to `tel:` and `mailto:` built as the person's page builds them (`wayHref`, moved to `web/src/lib/wayHref.ts`). With several people the names alone, so the line stays short.
