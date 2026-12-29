# Design

## D1. One reader more, the same import

`web/src/lib/monicaFile.ts` turns Monica's file into the people `peopleFile.ts` already knows how to add, so what a saved id, one Undo, a second import and a deleted person mean stays as it is (`people-import`, D2). It reads both formats Monica has: `1.0` holds lists by type, `2.0` holds vaults whose contacts have values of fields the user can change. Both were read from Monica's source, and the reader was tried on the sample file of Monica's own tests.

| In Monica | Here |
| --- | --- |
| job, company, description | About |
| notes, gifts given and received, "around 40 years old" | To remember |
| gift ideas | Gift ideas |
| emails, phones, addresses, web addresses; the first city | ways; Lives in |
| other accounts, gender, food, pets, how you met, any other field | details |
| birthday, a yearly reminder | dates |
| another reminder, a task | a task under To do, repeating as it did; one that is over or off stays behind |
| topics to bring up | To talk about |
| money owed, not settled | Lent or Borrowed, "20.00 EUR, back from Marta" |
| tags; groups and categories | circles without a rhythm |
| stay in touch every n days, and its next day | a rhythm of their own, and not before that day |
| activities, calls, conversations; time together | only the last day in touch |
| favourite, archived, died | pinned, archived, died |
| the contact that is the user | left out |

Monica 4 leaves the reason of a debt out of its export, and the newer one leaves lent things out: nothing here can bring them, and the guide says so.

## D2. Ties

Monica 4 writes "A, child, B" for "B is A's child", and once more the other way round; two people have one tie here, so the second says nothing new. Its words map to ours. Those for step and god relations had none that turn over, so they are added on both sides. A kind of the user's own does not turn over here, so one with two names keeps both: "Landlord / Tenant".

## D3. The dialog

**Monica or OpenTodo People (.json)…** stands where OpenTodo People's line stood: the file says which it is, so nobody has to. A sentence says what is not brought, and another names those about whom more is written than fits.
