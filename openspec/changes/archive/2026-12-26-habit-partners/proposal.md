# Habit partners

## Why

A habit in OpenTodo is a private thing: nobody sees it, nobody notices when it is kept. The maintainer asked for accountability partners: share a habit with someone who watches and cheers, or do the same habit together, each for themselves.

What we read before designing (sources in `design.md`): making progress visible to someone helps reach a goal more than tracking it alone, and shared streaks go with more daily practice in Duolingo's own numbers. The evidence is suggestive, not proof, and none of it says that being checked on helps. So the feature shows a person's good days to someone they chose, gives that person kind things to do, and never reports a miss.

## What Changes

- A person can invite a **partner** to one habit, in one of two ways:
  - **Cheer me on**: the inviter does the habit, the partner sees it and cannot change it.
  - **Together**: both do it, each with a habit of their own, and each is the other's partner.
- Nothing is shared until the invited person accepts, and either person can stop at any time.
- A partner sees the habit's name, colour, schedule, the last seven days and its numbers. Never its notes, check-in notes, anchor, tiny version's text, reminders or project.
- A partner can:
  - send a **cheer**: a short line or emoji;
  - send a **wave**, once a day, while the habit is still to do;
  - leave a **sealed note** that opens by itself after a number of kept days the sender picks.
- The person who gets one can answer with a **thank you**, one tap.
- In Together, the days both kept are counted as **days together**. The count only grows: a missed day takes nothing away.

No new environment variable. No change to the op log. No dependency.

## Out of scope

- Groups, rankings, public profiles, bets and penalties.
- Sharing a habit that lives in a shared project (its members see it already), and habits of an account with end-to-end encryption (the server could not read them for the partner).
- Partners on another server, and people without an account.
- MCP, CLI and assistant tools: cheering is something a person does.
- System push for cheers: the bell carries them in this change; push is a follow-up with its own per-device choice.

ROADMAP.md: none (asked for by the maintainer).

## Capabilities

### New Capabilities

- `habit-partners`: inviting a partner to a habit, what each side sees, cheers, waves, sealed notes, thank you, and days together.
