# Tasks

- [x] 1. Add `FixedDestination`, `readHiddenDestinations`, and `setDestinationShown` in `web/src/lib/appearance.ts` to read/write `-<id>` entries in `user_prefs.sidebar_destinations` while preserving unknown entries. Verify with `npm test -- src/lib/appearance.test.ts` in `web/`.
- [x] 2. Update `web/src/app/sidebarDestinations.tsx` so hidden default-primary destinations leave `primary` and appear in `rest` (More), while keeping All workspaces unchanged. Verify with `npm test -- src/app/sidebar.test.tsx` in `web/`.
- [x] 3. Update `SidebarView`, `SidebarSection` in `web/src/app/AppearanceSection.tsx` and `web/src/app/appearanceSettings.stories.tsx` so every destination row has a show/hide switch. Verify with `npm test -- src/app/appearance.test.tsx` in `web/`.
- [x] 4. Update `docs/sidebar-counts-and-order.md` to explain hiding and unhiding any sidebar destination.
- [x] 5. Run web tests (`npm test`), linter (`npm run lint`), TypeScript check (`npx tsc --noEmit`), build (`npm run build`), and OpenSpec validation.
