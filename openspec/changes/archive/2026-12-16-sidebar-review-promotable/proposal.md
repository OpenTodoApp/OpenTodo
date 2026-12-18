# Review among the promotable sidebar destinations

## Why

GitHub issue #3074: a person who reviews often wants Review next to Inbox and Today, but it can only be opened from More. Settings → Appearance → Sidebar destinations already lets a person switch More destinations on and reorder them, but only Completed, Updates, Trash, New view and Focus; and the help page says it lists "every destination of the More group", which it does not.

## What Changes

- Review joins the promotable destinations: a switch in Settings → Appearance → Sidebar destinations, reorderable like the others, its due dot and tooltip kept among the primary items.
- While the workspace has Reviews off, Review is neither in the sidebar nor in that list, as Focus is with Focus off; the stored promotion is kept.
- The help page names the destinations that can be switched on.

The default sidebar is unchanged. No new op field: `sidebar_destinations` and `sidebar_order` already take any id, and older clients ignore and keep `review`.

## Out of scope

- Statistics, Locations and Routines stay in More only, and the Updates switch keeps showing while no project is shared: both are open questions in the issue left to the maintainer.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `appearance-preferences`: Review can be promoted.
