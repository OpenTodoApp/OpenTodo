# Tasks

- [x] 1.1 Health routes and `auth/status` give the version only with a session or token; `go test ./internal/httpapi -run 'TestHealthRoute|TestAuthStatusVersionAfterSignIn'`.
- [x] 1.2 The served description carries `info.version: "1"` anonymously and the server's version signed in, `private` cached; `go test ./internal/httpapi -run TestOpenAPIRoute`.
- [x] 2.1 The sign-in footer names no version; locales updated; `npx vitest run src/app/emailScreens.test.tsx` in web/, `make i18n-check`.
- [x] 3.1 The Obsidian plugin reads the health route with its token; `npm test` in obsidian/.
- [x] 4.1 Changelog fragment; `make docs`, `make docs-check`, `openspec validate --all --strict`.
