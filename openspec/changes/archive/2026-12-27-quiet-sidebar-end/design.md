# Design

## D1. The line goes, the version stays findable

Settings → About shows the version and a report carries it. A person who wants it opens Settings, then "About and support". Rejected: the version in the account menu, one more item for something read once a year.

The What's new dot leaves the sidebar with the line. `whats-new` already says that it is not on the main sidebar; it stays on About in Settings.

## D2. The sync status above the row

The status had the line's slot. With the slot gone, an empty one would leave a gap under the account row, so the line exists only while it is needed. Above the row it takes one line from the scroller and the row under the pointer stays where it is. Rejected: under the row, which would push the row up.

## D3. Proposal, patterns and budget

No proposal story: nothing is added, one line is removed at the maintainer's request. Row in `docs/design-decisions.md`. Chrome rows, destinations, scroll regions and shortcuts are unchanged.

## Data model and size

None; the first load gets smaller.
