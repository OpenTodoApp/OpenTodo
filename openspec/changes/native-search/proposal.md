# Proposal

## Why

On the iPhone with Native screens on, every tab is native but Search: the magnifier in the header leaves the native frame for the web command bar, a sheet built for a keyboard and a mouse, with its Search, Add and Commands modes and a list of commands before any result. Finding a task is the one thing a phone's search must do, and it is the slowest screen the app has. pixari asked for as many native parts as make sense (rented Mac day, 30 Dec 2026).

## What Changes

- With Native screens on, Search on the iPhone opens a native search screen: a field with the keyboard up, and as the person types, the matching tasks as native rows, open ones first, then the matching projects and labels.
- A task row behaves as in a native list: its circle completes it with Undo, a tap opens its quick sheet. A project or a label opens its list.
- The last row, Search and commands, opens the web command bar with the text typed, for commands, filters, notes and people.
- The web app answers a new `search` view only for a shell that lists the `search` capability; it matches as the web search does and builds the rows as the native lists do. No task semantics in Swift.
- A shell without the capability, or a web app without the view: Search opens the web command bar as before.

Out of scope: Android (follow-up), iPad (its rail focuses the page's own search), commands, filters and notes natively, recent searches. No op field, route, setting, environment variable or dependency.

Roadmap: none (an enhancement of the native screens).

## Capabilities

### Modified Capabilities

- `native-surfaces`

## Impact

Contract `mobile/contract/schema/channel.json` (`ShellSearchQuery`, `ShellSearchResults`, `ShellSearchPlace`, view `search`) and `shell.json` (`search`), under `x-since` 6, and the generated files; fixture `search.json`; web `app/surfaces/searchView.ts`, `app/ShellChannelHost.tsx`; iOS `Surfaces/Search/SearchScreen.swift`, `Frame/FrameController.swift`, `Bridge.swift`.
