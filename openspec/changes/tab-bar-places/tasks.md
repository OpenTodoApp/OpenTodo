## 1. Data

- [x] 1.1 `tab_bar` in the op schema — `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, `go test ./internal/sync ./internal/httpapi`
- [x] 1.2 `tabBarPlaces(row, …)` reads the places with the fallbacks of D3; setters for a place, a move and Reset — `npx vitest run src/lib/tabBar.test.ts`

## 2. Web

- [x] 2.1 The tab bar and the touch tablet's rail draw the places, with counts, holds and the current place — `npx vitest run src/app/tabBarPlaces.test.tsx`
- [x] 2.2 The drawer leaves out the destinations the bar holds — same test
- [ ] 2.3 Settings → Appearance → Layout → Tab bar, with its story — test and `make shots` at 390 px light and dark

## 3. Native

- [x] 3.1 Contract version 3: `ShellBarItem`, `ShellBarIcon`, `counts.bar`, `navigated.barItem`, the `item` intent — `make bridge-contract`, bridge fixtures
- [ ] 3.2 Android frame: bar and rail from the places, the `item` intent, new icons — `FrameUiTest`, CI Android build
- [ ] 3.3 iOS frame: the same — CI iOS build

## 4. Records

- [x] 4.1 Decision in `docs/design-decisions.md`, guide in `docs/`, changelog fragment `changelog.d/Added/tab-bar-places.md`
