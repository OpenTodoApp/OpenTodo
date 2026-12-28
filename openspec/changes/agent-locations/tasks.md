## 1. Server

- [x] 1.1 Saved location match and address search in `create_tasks` and `update_tasks`, result `locations` (`go test ./internal/agenttools -run 'TestAssistant|TestSameNumbers'`)
- [x] 1.2 Geocoder over the map proxy's search with its limit and an in-memory cache; nothing sent with maps off (`go test ./internal/httpapi -run TestAgentLocationAddressSearch`)
- [x] 1.3 Tool schema descriptions and goldens (`go test ./internal/agenttools -update`)

## 2. Docs

- [x] 2.1 `docs/mcp.md`, `docs/assistant-proposals.md`; changelog `changelog.d/Changed/agent-locations.md`; `make docs`
- [ ] 2.2 `SECURITY.md`: the MCP and assistant tools' outbound address search (separate pull request, critical path)

## 3. Check

- [ ] 3.1 `make check`, `make openspec-validate`
