# Design

## Context

`workspace-feature-switches` gave each workspace a map of switches, where a missing key means on. It said sharing is not switchable, because sharing is part of the core. It stays part of the core: on for everyone, never removed. What changes is that a person who does not use it can put it away.

## Decisions

### D1. A workspace feature, not a personal preference

The other large features are switches of the workspace, on the same pages. A second kind of switch would need its own rules for All workspaces, offline and who may change it. In the default workspace, which has one member, the two are the same.

A preset or "personal mode" was rejected: it hides several things under one name, and nobody can say later what it did.

### D2. On for everyone, and never suggested

`CoreFeatures` leaves the key out, so a new account has sharing on. Sharing is not in the discovery order: the setup shows no tile for it, the setup's starts do not write it, and the blocks button does not count it. The palette still offers "Turn on Sharing" while it is off, as for every feature.

### D3. Off hides starting, never what is there

This is the existing rule ("Off SHALL hide starting, never stopping"), and for sharing it matters most: someone must never have a project others can see and no sign of it. So the switch is read together with the data:

| Control | Still shown while off when |
|---|---|
| Share on the project page and its ⋯ menu, Shift+S | the project has other people, a public link or a waiting invite link |
| Share in the sidebar's row menu | the project has other people |
| Assignee on the task | the task's project has other people, or the task is assigned |
| Assign in the palette, Shift+A | the task's project has other people |
| "Assigned to me" in Views, the palette and `g a` | any project has other people |
| Publish page of a task or a note | it is published |
| Invite a habit partner | the habit has a partner |

Members are cached on the device. Public links and published pages are asked from the server as today, and the project page asks for waiting invite links too, only while Sharing is off. Offline, a project whose only trace of sharing is one of these links shows no Share until the device is online again; the Share dialog could not change them offline anyway. The sidebar's row menu does not ask, to keep opening a menu free of requests.

The address `/assigned` keeps working and shows the list, unlike other features' pages: it is a view of the person's own tasks.

### D4. Not a permission

The server's routes do not read the switch. An owner who needs to forbid sharing has roles for that; a switch that hides must not look like a lock.

## Data model

No new field. `features` on a workspace accepts the key `sharing`. An older server refuses the key with 400 `invalid_input`, and the page shows its message; an older app ignores the key, since stored unknown keys are kept.

## Interface budget

No new screen, pattern, destination or shortcut, so there is no proposal story. One row is added to Settings → Features and one to a workspace's Features tab, with the patterns those pages use. With the switch off every screen has fewer controls.

## Size

No dependency. The image and memory do not change.
