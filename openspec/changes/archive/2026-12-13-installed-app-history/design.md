# Design

## D1. Two buttons in the sidebar's header row

Back and Forward are two small icon buttons (arrow left, arrow right, mirrored right to left) between the workspace control and Search in the expanded sidebar's header row. They call `history.back()` and `history.forward()`, so they take the same path as the browser's own buttons: the router's `popstate` handler, the leave guard of an unsaved page and an open overlay's Back-to-close all work as they do for the keyboard shortcut.

Each is off when the Navigation API (`navigation.canGoBack`, `navigation.canGoForward`, updated on `currententrychange`) says there is no step. Where the API is missing, both stay on; a step with nowhere to go does nothing.

Rejected: a bar above the content column (the shell has no desktop top bar, "No desktop top bar"); a pair in every page header (page headers belong to their page and already hold up to two actions); the icon rail (it stacks single marks, and Back and Forward would push the destinations down by two rows; the expanded sidebar is one keystroke away).

## D2. Only in the installed app on a computer

They show when the display mode is `standalone` (or `navigator.standalone` on iPadOS), there is no native shell (`shell()` is null: the native frame draws its own Back, "Hosted in a native frame"), and the sidebar is not the phone drawer (from 768 px). A browser tab has its own buttons; a phone has the tab bar, Back in the bar and the edge swipe.

## D3. Its own chunk

The buttons load as their own chunk, only in the installed app. While it loads, two empty slots of the same size keep the header row from shifting. The entry chunk grows by the lazy import only.

## Interface budget

No row of chrome is added: the two buttons sit in the existing header row, whose height does not change. No task property, primary destination or scroll region is added. No shortcut is added to the registry: the browser's own Back and Forward shortcuts already work in the installed window. With the buttons, a long workspace name ends with its ellipsis earlier; the full name stays the control's tooltip.

## Data model

None.
