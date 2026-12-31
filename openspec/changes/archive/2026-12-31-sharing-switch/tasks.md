# Tasks

## 1. Switch

- [x] 1.1 Server accepts `sharing` in the features map and new accounts keep it on; verify with `go test ./internal/sync ./internal/httpapi`
- [x] 1.2 Sharing in Settings → Features and in a workspace's Features tab, left out of the setup and the blocks button; verify with `npm test` in web/ (FeaturesSettings, workspacesSettings, features)

## 2. What off hides

- [x] 2.1 Share, Assign, "Assigned to me", Publish, habit partners and Delegate follow the switch, and stay where something is shared; verify with `npm test` in web/ (sharingSwitch)
- [x] 2.2 Every shipped language has the new texts; verify with `make i18n-check`

## 3. Finish

- [x] 3.1 Docs, roadmap, decision row and changelog fragment; verify with `make docs-check` and `make repo-check`
- [x] 3.2 Look at the screens before and after at 1280 and 390 px, light and dark; verify with the shots in the pull request
- [x] 3.3 Security review of the diff, then `make check` and `npm run build` in web/
