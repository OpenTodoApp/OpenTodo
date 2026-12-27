## 1. Android sidebar icons

- [x] 1.1 `scripts/native-icons.mjs` and its test; `SidebarIcons.kt` generated and checked by `make repo-check`
- [x] 1.2 `SidebarScreen.kt` draws the icon, or the colour's dot, in a 20 dp slot

## 2. Pages under the iPad rail

- [x] 2.1 `ShellFrame.insetStart` and `insetEnd` in the contract
- [x] 2.2 iOS frame: the page fills the width under a side rail and sends the room; test
- [x] 2.3 Web: `main` keeps the room as its margin; test

## 3. Workspaces in the native sidebar

- [x] 3.1 The `sidebar` view's workspaces group; tests
- [x] 3.2 The `navigate` intent switches workspace on `/workspaces/<id>`; test
- [x] 3.3 iOS and Android draw the group's icons
