# Design

## Context

The tile and notification have to work offline and with an older web app. The existing native kit has the app’s typography, colours, touch targets, bottom sheet and tablet dialog.

## Decisions

1. Reuse the Quick add option cards, rows and check mark, the sidebar icons and the Project picker’s list conventions. A platform dialog cannot follow the app’s theme. A new WebView would require loading the server to change one device preference.
2. Keep the title and dismiss action above one scroller. Group the built-in destinations, projects and saved views in published order. Keep the active row selected for assistive technology and Unpin reachable even when its source is missing. A row changes the pin immediately. A menu suggestion still requires an explicit action.
3. No new destination, screen, dependency, web bundle cost, network call, database field or synced write. No change to how the engine chooses tasks. A pin stays local to the phone.

## Risks

Long names and short windows must leave the choices and confirmation reachable. Hide private names when locked and revalidate the key after a permission request. Exercise dismissal, missing and locked publications and duplicate names on Android.
