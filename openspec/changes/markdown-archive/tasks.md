## 1. The writer

- [ ] 1.1 One Markdown writer for task lines shared by `ot vault` and the archive; the vault guide's vectors pass in Go and TypeScript (`go test ./...`, `npm test` in `web/`)
- [ ] 1.2 Notes, habits, completed months and `README.md`; golden files under `testdata/` checked by `go test ./...`

## 2. Where it goes

- [ ] 2.1 After each scheduled backup, write the archive to the destination when the owner switch is on; skip accounts with end-to-end encryption; `go test ./...` covers folder, S3 and WebDAV fakes
- [ ] 2.2 Settings → Data: Download Markdown archive, built on the device, offline included; `npm test` and `npm run build` in `web/`

## 3. Docs

- [ ] 3.1 `docs/markdown-archive.md`, links from backups and import-export, changelog fragment `changelog.d/Added/markdown-archive.md`; `make docs` and `make docs-check`
