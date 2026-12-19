## 1. Server

- [x] 1.1 Migration `calendar_feed_without_habits`; `Store.FeedIncludesHabits`, `SetFeedIncludesHabits`; `Feed.IncludeHabits` (go test `./internal/store ./internal/calfeed`)
- [x] 1.2 `PATCH /api/v1/calendar-feeds/feed`, the feed leaves habits out and changes its ETag, rotation keeps the choice, 404 without a feed, 400 on a bad body (go test `./internal/httpapi -run TestCalendarFeedWithoutHabits`)
- [x] 1.3 docs/api.md, docs/openapi.json and the v1 surface (`TestOpenAPIDescription`, `TestV1SurfaceIsAdditive`)

## 2. Settings

- [x] 2.1 "Include habits" switch under the feed URL saves at once (vitest `src/app/calendarFeedsSettings.test.tsx`); catalogues translated (`make i18n-check`)
- [x] 2.2 docs/calendar-feeds.md; `npm test` and `npm run build` in web/, `make docs-check`, `make openspec-validate`
