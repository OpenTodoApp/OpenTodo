# Hide or show any sidebar destination

## Why

Settings → Appearance → Layout → Sidebar destinations only offers a show/hide switch for the six promotable destinations (Completed, Updates, Trash, New view, Focus, Review). The six default-primary destinations (Inbox, Today, Upcoming, Anytime, Calendar, Views) can be reordered, but cannot be hidden from the primary sidebar. Users who do not use Anytime or Views (GitHub issue #3292) have no way to hide them without crowding the primary list.

## What changes

- Every destination row in Settings → Appearance → Layout → Sidebar destinations gets a switch: the six default-primary destinations start on, and the six promotable destinations start off.
- Turning a default-primary destination off hides it from the primary sidebar items and moves it into **More** (the More menu on desktop, the More group on touch), so it remains reachable and its keyboard shortcut still works.
- Hidden default-primary destinations are stored in the existing synced `user_prefs.sidebar_destinations` field with a `-` prefix (e.g. `-anytime`, `-views`), requiring no new op field or schema change; older clients ignore unknown entries and keep them unchanged.
- `docs/sidebar-counts-and-order.md` documents hiding and unhiding any sidebar destination.

## Out of scope

- Hiding sidebar groups (Favourites, Projects, Labels, Views group) or sidebar spaces (Notes, Habits, Goals).
- Changing the phone tab bar's default places or custom tab bar places (`tab-bar-places`).
- Changing the All workspaces sidebar (which keeps its three combined destinations).
- No new mandatory environment variables and no breaking change to the op log format.

## Roadmap

Advances issue [#3292](https://github.com/OpenTodoApp/OpenTodo/issues/3292) under sidebar customization (`sidebar-polish` follow-up).
