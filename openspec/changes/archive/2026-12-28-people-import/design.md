# Design

## D1. Where each thing goes

`web/src/lib/peopleFile.ts` reads the file, trusting nothing in it: a value of another type is as if it were not there, and every text is cut to the limit its field has here.

| In People | Here |
| --- | --- |
| name, nickname, place, time zone, starred, private | the same on the person |
| role, work, about | About, the first two on a line of their own |
| ways | the same; a handle, which has no kind here, becomes a detail |
| pronouns, interests, how you met and when, own fields | details; one too long for a detail goes to To remember |
| birthday and other days | the same; an anniversary keeps its name as a label |
| circles with their rhythm and colour | a circle with that name, used when there is one already |
| a rhythm of one's own | a circle named by the rhythm ("Every 2 weeks"), when their circles do not already ask for as much |
| not before a day | the same |
| last moment | the day last in touch; the moment stays behind |
| to remember, gifts | To remember, Gift ideas; a gift given or received is a line to remember |
| next, promises | an open task under To talk about, To do (yours) or Waiting on (theirs), with its day; a task that is already here is linked, not made again; what is done stays behind |
| ties | the same |

A person marked archived or who has died comes in no circle, so that nothing says it is time to hear from them, as People did. For one who has died the days become details, so Today never names a birthday.

A remark marked private hides the whole person from AI apps: here only a person can be hidden, not a line about them. Something private still open stays under To remember, since a task can be read by AI apps; one that is already a task here is linked.

## D2. The same file twice

A person's id is worked out from the card id the file gives them, so the same person is found again, also from another device and under a changed name. Someone found is marked **Already in People** and left as they are. An id whose person was deleted, by an undo or by hand, is written anew. Ties are made between two chosen people and between a chosen one and one already here.

## D3. The dialog

**OpenTodo People (.json)…** is one more line under the vCard file. The list of who was found is the same; everybody who is not here yet is chosen at the start, since this is the user's own book moving, not an address book to pick from. Under it one sentence says that the diary and photos stay behind: something kept elsewhere must not vanish without a word.

## D4. Kinds of tie

`spouse`, `ex`, `cousin` and `housemate` read the same from both sides; `grandparent` and `grandchild`, `auntuncle` and `niecenephew`, `mentor` and `mentee` turn over. People is not in a release yet, so no app shows one of these as a bare word.
