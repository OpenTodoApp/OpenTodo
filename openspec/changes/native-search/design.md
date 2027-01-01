# Design

## D1. One view, asked again on each change of the text

`search` takes `ShellSearchQuery` {`text`} and answers `ShellSearchResults`: `tasks` (at most 30 `ShellRowView`, as `rowView` builds them for a native list, so the row, its circle, its menu and its swipes are the list's), `places` (at most 8 `ShellSearchPlace`: `route`, `name`, `kind` project or label, `color`), `more` (the row that opens the web command bar with the text) and `words` (the field's placeholder, the empty and no-match lines, Cancel). An empty text answers no rows. The shell drops the subscription and asks again 150 ms after the last key.

## D2. Matching is the web search's

Titles and notes are matched with the command bar's matcher (`ui/Combobox/match`), the same folding of accents and case and the same tiers: a match at the start of the title, then in a word, then anywhere, then in the notes. Open tasks come before done ones, then by tier, then by due day. A locked encrypted account answers nothing and says so, as `find` does.

## D3. A native screen over the frame

The screen is a SwiftUI page in the frame's sheet layer, over the list and the bar: the field at the top with the keyboard up and Cancel, the rows under it drawn by the native list's row view. A tap on a task opens its quick sheet over the search, as a native list does; a project or a label closes the search and opens its list. Search and commands closes the screen and sends the existing `tab` intent for Search with the text, so the web command bar opens with it.

## D4. Capability and contract

`search` is listed by the iPhone shell with the frame and the native lists. Everything new is a new name under `x-since` 6, which is not released yet, so the contract `VERSION` stays 6. A web app without the view: the frame sends `tab` Search as before.
