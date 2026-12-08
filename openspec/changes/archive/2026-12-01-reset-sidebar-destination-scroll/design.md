## Decisions

Quick Add rebinds its existing header measurement when navigation replaces the header. The existing focus and scroll anchoring paths remain in use.

The Tasks sidebar explicitly requests a scroll reset through the router. The router applies it only when the destination changes and the navigation is accepted, as part of the existing page swap. This covers the primary destinations, More, project, label and saved-view rows, favourites and sidebar search.

Resetting on every route change would also affect task return and history navigation. Putting the reset in the sidebar's click events would bypass the router's no-op and leave-guard checks.

The change uses the existing content scroller. It adds no UI controls, rows, scroll regions or shortcuts. No dependencies, container or data model changes are needed.
