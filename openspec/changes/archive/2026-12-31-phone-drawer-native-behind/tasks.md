## 1. Contract and web

- [x] 1.1 `ShellCovered.drawer` and capability `frame-drawer`; `node scripts/bridge-contract.mjs` — `--check`
- [x] 1.2 The page reports the drawer alone and draws only it meanwhile — `npx vitest run src/app/ShellChannelHost.test.tsx`

## 2. Shells

- [x] 2.1 iOS: the list stays behind the drawer, the page over it, the bar on top; the shell lists `frame-drawer` — `FrameTests`, `NativeScreensTests`, shots on a Mac
- [x] 2.2 Android: the same in `Frame.kt`; the shell lists `frame-drawer` — `BridgeFixtureTest`, CI emulator

## 3. Records

- [x] 3.1 Changelog fragment `changelog.d/Fixed/phone-drawer-native-behind.md`
