## 1. Contract and web

- [x] 1.1 Optional `textScale` on `ShellTheme` (`make bridge-contract`; `node scripts/bridge-contract.mjs --check` keeps the additive rule)
- [x] 1.2 `nativeTheme` carries the step, absent at Default; the theme is sent again on a text size change (`nativeRoles.test.ts`, `ShellChannelHost.test.tsx`; fixture `theme-user.json` at Largest)

## 2. Native screens

- [x] 2.1 iOS: kit type at the exact scale, the nearest Dynamic Type size in the environment, quick add's field (`KitThemeTests`)
- [x] 2.2 Android: the kit's font scale from the theme (`KitThemeTest`)
- [ ] 2.3 Check on a device or simulator at Largest: native list, header and quick add grow; Default follows the phone again

## 3. Wrap-up

- [x] 3.1 Changelog fragment; `npm test`, `npm run build` in web/; `openspec validate --strict`
