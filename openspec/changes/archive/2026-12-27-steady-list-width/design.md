## Decisions

### D1: the scroller reserves the scrollbar's room on list pages

`scrollbar-gutter: stable` on `[data-main-scroller]` while it holds a list (`:has([data-list-room])`), as the sidebar already does. Overlay scrollbars (macOS, iOS, Android) take no room, so nothing changes there. Other pages (calendar, settings) are left alone. Rejected: measuring the column outside the scroller, which would also count the docked task panel.

### D2: 115 rem

The surface of a maximised 1920 px window is 1596 px with the default 16 rem sidebar and 1796 px with the sidebar folded (3.5 rem): both below 115 rem (1840 px), so 1080p never gets the column. A 2560 px window gives 2236 px, past it.
