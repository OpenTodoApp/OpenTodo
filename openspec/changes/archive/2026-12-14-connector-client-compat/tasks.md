## 1. Registration

- [x] 1.1 `POST /oauth/register` decodes loosely and ignores unknown metadata; test with Claude's RFC 7591 fields

## 2. Tool schemas

- [x] 2.1 Task `flow_mode` enum without `""`
- [x] 2.2 Section `flow_mode` enum with `project` (stored as `""`); test
- [x] 2.3 Test: no tool schema lists `""` in an enum; golden files updated
