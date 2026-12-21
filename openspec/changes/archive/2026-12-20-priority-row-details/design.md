# Design

## Context

`DisplayOptionsBody` renders the shared Show on rows switches. Built-in views, project lists, label lists, and saved views carry their existing hidden-property choices to `TaskRow`. The open-task priority mark in `TaskRow` supplies both the visible bars and the accessible name.

## Goals / Non-Goals

- Use the existing display panel and persistence. Support switching layouts without a second setting.
- Keep priority editing, sorting, grouping, and the independent Filled / Outline only appearance choice outside this feature.

## Decisions

1. **Store a default-shown row property.** Add `priority_details` to the hidden-property handling and to the existing saved-view API allowlist. Keep the same ops and list-level ownership as other Show on rows properties. The choice applies in Today, Upcoming, Inbox, and eligible project, label and saved List views. Offer it on a new saved view in List layout too. Omit the control from card-only or completed-only surfaces and from compact/native phone screens that do not show the marks. A global or per-layout setting would add a second preference model for the same display choice.
2. **Gate the mark in the shared list row.** Use the row's hidden properties to omit the mark from both visible render paths. When hidden, keep one screen-reader-only priority label with the existing localized name and level in the row's reading order. Priority 4 and completed rows retain their current mark behavior. Rendering a hidden copy of the complete mark would couple accessibility to the layout and could duplicate speech.
3. **Keep the existing interface.** Follow the existing Display options popover and the **Rows and chips** rules in the interface guide. The switch adds no list chrome, default row properties, sidebar destinations, scroll regions, or shortcuts. Keep the property labels in the lazily loaded display panels to stay within the first-load budget. Use the existing panel and row stories for review. There is no new interaction pattern or screen to prototype.

## Risks / Trade-offs

- A saved view's REST validation can reject an unrecognized row property. Test the new value through the existing endpoint and keep rejecting unrelated values. Older clients can display their prior default for the unrecognized value.
- Detailed rows with only a priority mark must collapse the empty metadata line. Check that the accessible announcement is still present exactly once in both layouts.
- No migration, op field, API route, dependency, or container impact is expected. Bundle size remains subject to the existing budget.
