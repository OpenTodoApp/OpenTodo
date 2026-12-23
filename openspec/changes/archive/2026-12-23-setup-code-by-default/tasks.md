# Tasks

- [x] 1.1 `OPENTODO_SETUP_CODE` empty or unset means `required` — `go test ./internal/config -run TestSetupCodeSetting`
- [x] 1.2 First-visitor warning names `OPENTODO_SETUP_CODE=off` — `go test ./internal/httpapi -run 'Setup|Identity'`
- [x] 1.3 Docs and `docker-compose.yml` comment; changelog fragment — `make docs`, `make docs-check`
