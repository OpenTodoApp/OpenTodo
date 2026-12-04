# Design

## Context

Chromium evaluates width media queries against the printable area during printing. An A4 page with default margins can be narrower than `48rem`. That change reaches the shell's media-query subscription and replaces the rendered desktop list with a lazy phone screen during capture. A one-task Today fixture produced a blank A4 PDF. Keeping the screen breakpoint during the same capture preserved the title and task.

## Decisions

### D1. Keep screen media-query results while print media is active

Read and subscribe to the screen query through its existing React hook. Keep its last screen result while print media is active and refresh when the browser leaves print media. The print stylesheet can still use the printable width for paper layout. Ctrl+P, Cmd+P and the browser menu continue to use the browser's own Print command. The in-app menu continues to call `window.print()` after it closes.

Intercepting the keyboard shortcut would leave the browser menu and direct PDF generation exposed to the layout switch. Forcing desktop layout during print would also switch the rendered view for a list opened on a phone.

## Data model and sync

Print uses the rendered list and writes no data. The same behavior applies offline. There is nothing to sync.

## Interface budget and size

The change adds no chrome, task properties, destinations, scroll regions or keyboard bindings. It adds no dependency and leaves the first-load budget in place.
