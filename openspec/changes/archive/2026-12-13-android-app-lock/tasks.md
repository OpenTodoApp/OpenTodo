## 1. Android

- [x] 1.1 `AppLock` rules: when it locks, the bridge argument and answer (`AppLockTest`)
- [x] 1.2 The cover, the prompt, Back and recent apps in `MainActivity`; `confirmAppLock` before turning on (CI compiles and lints the app)
- [x] 1.3 `app-lock` capability and `appLock` method in `Bridge` (`AppLockTest`, `BridgeFixtureTest.appLockFollowsTheFixture`)

## 2. Contract and web

- [x] 2.1 `app-lock` in `ShellCapability` (`make bridge-contract`); fixture `app-lock.json` (`UPDATE_BRIDGE_FIXTURES=1 npx vitest run src/lib/shellBridge.fixture.test.ts`)
- [x] 2.2 `appLock()` in `lib/shell.ts`; the App lock card in Settings → Account → Security, the copy, the index and the catalogs (`npx vitest run src/app/appLock.test.tsx`, `node scripts/i18n-check.mjs`)

## 3. Docs

- [x] 3.1 `docs/android-app.md` "App lock", the changelog fragment
