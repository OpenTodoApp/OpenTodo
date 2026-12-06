# Design

## D1. A built-in start view

`projects` joins `BUILTIN_START_VIEWS`. `openStartView` already navigates to `{ view }` for a built-in, and `{ view: 'projects' }` is the Projects page's route (`/projects`, Active tab). No new kind in `ResolvedStart`, no fallback of its own: the page always exists and no workspace feature switches it off (`ROUTE_FEATURES` has no entry for it), so it never falls back and never shows the "start view was deleted" notice.

It sits in the Built-in group after Upcoming and before Completed, labelled "All projects", the name the sidebar's **All** button, the `g Shift+P` shortcut and the guide page already use, so no string is added.

## D2. Compatibility with older clients

The start view is per device (`meta.startView`), never synced, so only an older build of the app on the same device can read the new value (a server rolled back to an earlier release, or a cached build before it updates). That build's `resolveStartView` maps any value outside its built-in list to the Inbox without a notice and without rewriting the preference (the last line of the function since the start view was introduced), so it opens on the Inbox and the choice comes back when the device updates. Its Settings select has no matching option, so the browser shows the first one; picking any choice there replaces the value. That is cosmetic and limited to the downgraded build, so no second key or encoding (such as storing it as a saved view id, which an older build would treat as deleted and reset with a notice) is worth its cost.

This version closes that gap for later values: the select shows the Inbox for any value it does not recognise, matching what the launch opens.

## D3. Last used

The Projects page is already a list for Last used (`listOf` keeps `projects`, start-view-last-used D2), so the two choices agree: with Last used, leaving the app on the Projects page reopens it too.

## D4. Phone

The phone UI (`web/src/phone`) does not read the start view: launch and the Tasks space run through the shared shell's `openStartView`, and the Projects route renders on the phone (its own screen with the title "Projects"). So the option works on the phone with no change there, and stays visible in the phone's Settings.

## D5. Interface budget

One `<option>` in an existing select. No new row, chrome, scroll region, sidebar destination, shortcut or helper text.

## D6. Data model, size, memory

No op, field, table or migration; the stored value is one more string in the existing meta row. No dependency; a few bytes of first-load code.

## D7. Focus at launch

The Projects page focuses its find field on a fine pointer. As a start view that would put focus in "Find a project…" on a cold desktop launch, against the rule of `pageFocus.tsx` that the first load and its start-view redirect keep focus where the browser put it, and a single-key shortcut typed at once would land in the field. `openStartView` called by the launch (`replace: true`) marks the history entry it leaves on (`startViewLaunch` in `history.state`, beside the keys others keep there), and the page reads `openedByLaunch()` once when it mounts: marked, no autofocus. A page opened any other way, the Tasks space included (no `replace`), is a new entry without the mark and keeps the autofocus. The mark lives with the entry, so a reload of that entry keeps focus where it is too, which matches the first-load rule. No ref shared across modules and no timing: the shell's `launching` ref is cleared once the launch resolves, before the page mounts.
