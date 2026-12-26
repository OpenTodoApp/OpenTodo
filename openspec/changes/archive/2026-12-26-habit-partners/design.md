# Design

## Context

A person's habits are ordinary tasks in their personal scope. Scopes are the unit of sharing in sync: whoever sees a scope sees all of it, notes and records included. Membership is server state, never an op.

## What the research says, and what we do with it

| Finding | What we do |
| --- | --- |
| Monitoring progress helps reach goals (138 randomised experiments, d = 0.40), more so when progress is reported to others (a comparison between studies, so suggestive). [Harkin et al. 2016](https://eprints.whiterose.ac.uk/id/eprint/87431/) | The partner sees kept days without anyone having to report them. |
| Duolingo reports that learners with a Friend Streak are 22% more likely to do their daily lesson (a correlation, their own figure); it works without asking the friend to do anything; the hardest step was the first invite; five friends were enough. [Product lessons](https://blog.duolingo.com/product-lessons-friend-streak/) | Seeing is passive and needs no action. Inviting is one short sheet. Five partners a habit. |
| Buddies in habit apps were tried in a small study (38 people, three weeks): too small to conclude from. [Biedermann et al. 2023](https://research.ou.nl/en/publications/the-effect-of-social-support-features-via-buddies-in-app-based-ha/) | We promise no effect in the app or the docs. |
| Help can feel like pressure; some studies of couples found support worked best when it was not felt as support, others did not repeat it. [Overview](https://en.wikipedia.org/wiki/Invisible_support) | No "Anna missed a day" message exists. A missed day is an empty mark, never red. A wave is once a day and only while the habit is still to do. |

## Decisions

### D1. A partnership is server state, the partner gets a view, never the rows

`habit_partners` holds one row per invitation or partnership, like `project_members`. The partner's device never receives the habit's ops: the server computes a small view (`internal/habits`, the numbers every device computes) when asked. Rejected: a scope of its own per shared habit, because records, check-in notes and tallies would travel to the partner, a habit would have to move between scopes (`scope_change` refuses it), and stopping could not take back what was synced.

### D2. Cheers are account data beside the partnership, not ops

A cheer goes from one account to another and belongs to neither scope. Like notifications and invitations it lives in a table (`habit_cheers`) and is removed with the partnership. Sending needs a connection. The last view is cached on the device and readable offline.

### D3. Two modes, one row

`mode` is `watch` or `together`. `task_id` is the inviter's habit; `partner_task_id` the invited person's own habit, set on accepting a Together invitation: one of theirs, or a copy the server creates through `ApplyStrict` with the title, rule, goal and colour, never notes, project, anchor or reminders. After that the two habits are independent.

### D4. Inviting tells nothing about who has an account

An invitation is by email. The answer is the same 202 whether or not an account has that address, as `member-add-consent` D2, and counts toward the same 30 adds an hour. Until it is accepted the inviter sees the address they typed and nothing else. It expires after 14 days.

### D5. What the partner sees

Title, colour, rule, goal and unit, the last seven days with their states, streak, kept days, and whether today is kept. Days before the habit existed are blank. A day that is not kept is `missed` in the data, as in the habits route, and drawn as an empty mark.
A view is absent (`habit: null`) when the habit was deleted, stopped being a habit, moved into a shared project, or its owner turned encryption on.

### D6. Sealed notes open by kept days

A sealed note stores the doer's kept days plus the number the sender picked (1 to 100). It opens when the doer's kept days reach it, checked when the doer's list is read. Until then the doer is told who left it and how many days are left, not the text. Once open it stays open.

### D7. Days together

The count of dates on which both habits have a kept day (done or tiny) since the invitation was accepted. It is derived on read, never stored, never a streak.

### D8. Rate limits

30 cheers a day per sender and partnership, one wave per doer and day, five sealed notes waiting per sender and partnership, five partners per habit and fifty partnerships per account.

## Data model

Two tables, `habit_partners` and `habit_cheers`, both `ON DELETE CASCADE` from `users`. No op field, no Dexie entity in the op log. Cheers and partnerships are not in the readable export in this change.

## Screens

Proposals in the workbench, `Proposals/habit-partners` (`web/src/proposals/habit-partners.stories.tsx`): **A Side by side**, **B Two rings**, **C Postcards**. The maintainer chose **B Two rings** on 2026-12-26: a ring each, apart while one is still to do, joined with a check once both are done, and a week where a day both kept is one shape. All three stay within the interface budget: no new sidebar destination, no new row of chrome above the first habit, no new shortcut.

## Risks

- A partner can be unkind. Either side stops with one action, which also deletes every cheer between them; there is no way to write to someone who did not accept.
- Computing a view reads the doer's tasks. One read per person per request, at most fifty partnerships.
