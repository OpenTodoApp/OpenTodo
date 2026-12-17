# Design

The alternatives are drawn in `web/src/proposals/settings-regroup.stories.tsx` (`Proposals/settings-regroup`), as the section list a phone shows; from 1024 px the navigation pane shows the same groups and order.

- **Now: 15 sections**: today's list for an owner, for comparison.
- **A: Fewer sections**: nine sections in three groups, "This server" apart at the end, About in the footer.
- **B: Short list, then More**: six sections, "More settings" with three more (closed and open), then "This server".

Shots: `make proposal-shots NAME=settings-regroup` (1280 and 390 px, light and dark).

## D1. Where each page goes (both variants)

| Today | Proposed |
|---|---|
| Account → Profile, Security, Invitations | Account → Profile, Security, Invitations |
| Language and region | Account → Language and region |
| General → Start view and briefing, Priorities, Tasks, Keyboard | Tasks → the same four pages |
| General → Focus timer, Notes, Maps | Features → under the Focus, Notes and Maps rows |
| AI; Integrations | AI and integrations, their pages unchanged |
| People; Server | Server administration, owner only, at the end |
| About | The footer line's "About and support" |

## D2. Recommendation

A. It removes the mixed drawer and the far-away feature settings without hiding anything; B's fold saves height but puts Capture and Integrations one tap further away, and a fold in Settings is a second pattern beside the search.

## D3. Chosen: A, built with three smaller steps

The maintainer chose A (2026-12-17). Built with smaller moves than drawn, to keep addresses and permissions as they are:

- AI and Integrations stay two sections in "Together and connected"; merging them would move every integration page's address for little gain.
- People and Server stay two sections in "This server" (owner only); each keeps its own permission rule.
- Tasks keeps the route id `general` (`/settings/general/...`), so old links and the help screens keep working; only the label changes.
- Focus timer, Notes and Maps are pages of Features (`/settings/features/focus|notes|maps`); the Features list moves to `/settings/features/all`. Old addresses redirect.
- About leaves the list and opens from "About and support" under it.
