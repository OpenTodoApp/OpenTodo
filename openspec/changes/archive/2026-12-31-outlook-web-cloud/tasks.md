## 1. Recognition

- [x] 1.1 `mail.js`: `outlook.cloud.microsoft` host; `HEADER_SELECTORS.outlook` sender `[id$="_FROM"]` and the subject list; `recognizeMail` takes `header.subject` when the title has none (never a list title); `readMailHeader` returns `{name, email, subject}` (`node --test extension/mail.test.js`)
- [x] 1.2 `mailOf(ext, tab)` in `mail.js`; `popup.js` and `background.js` both call it, and the background fills a mail in `capture()` via `prefill` (`node --test extension/background.test.js`, `popup.test.js`)
- [x] 1.3 `popup-state.js`: `prefill` does not repeat a selection that is the subject (`node --test extension/popup.test.js`)
- [x] 1.4 Fixture `testdata/mail/outlook-cloud-message.json` (list title in the tab, subject in the header) and the reading-pane selector tests (`node --test extension/mail.test.js`)

## 2. Version, docs, spec

- [x] 2.1 Extension 0.8.3 in `manifest.src.json` and the Extension changelog; `README.md` and `docs/capture.md` describe the new host, the reading-pane subject and Clip to note on a message
- [x] 2.2 Changelog fragment `changelog.d/Fixed/outlook-web-cloud.md`
- [x] 2.3 `npm test` in `extension/`, `make extension` (builds both packages, lints the Firefox one), `openspec validate --all --strict`

## 3. Ship

- [x] 3.1 Open the pull request; CI green; archive the change with `openspec archive outlook-web-cloud --yes`
