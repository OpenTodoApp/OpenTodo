# Tasks

## 1. Store and draw

- [x] 1.1 Add `web/src/lib/backgroundPicture.ts`: the device-stored choice and picture, the opacity clamp, the scaling to 1600 px JPEG, and the root attribute and variables; verify with `npx vitest run src/lib/backgroundPicture.test.tsx`
- [x] 1.2 Draw it from `index.css` under a veil of each pane's colour from 768 px, with `data-app-shell` on the shell; verify by looking at the app in light and dark at 1280 px
- [x] 1.3 Add the Background picture row to Settings → Appearance with the choose, replace and remove buttons, the three modes and the opacity slider; verify with `npx vitest run src/app/backgroundPictureRow.test.tsx`

## 2. Finish

- [x] 2.1 Add the changelog fragment `changelog.d/Added/background-picture.md` and the new strings to `web/src/locales/messages.json`; verify with `make i18n-check`
- [ ] 2.2 Archive this change once merged
