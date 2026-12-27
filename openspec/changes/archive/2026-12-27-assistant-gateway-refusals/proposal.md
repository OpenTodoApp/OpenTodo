# Proposal

## Why

Issue #3768: the compatible endpoint of OpenCode's gateway (`https://opencode.ai/inference/openai/v1`) fails **Test connection** with "the provider refused the request (provider_error)", whatever the model. Every Chat Completions request carries `stream_options: {"include_usage": true}`, which some OpenAI-compatible gateways refuse with a 400 naming that parameter. The server knows the status and the parameter, but the message shows neither, so the owner cannot tell a refused parameter from a bad key or model.

## What Changes

- **Asked again without `stream_options`.** A 400 whose error names `stream_options` (or one of its fields) is asked again once without it, on the server and in the on-device assistant, like the `max_tokens` and `reasoning_effort` retries. The answer then carries no token counts.
- **A refusal says what was refused.** A refused request's message names the parameter the provider's error names, when it is an identifier (letters, digits, `_`, `.`, `[`, `]`, up to 64), never the provider's own message. **Test connection** shows the HTTP status beside the code.

Not **BREAKING**: no op field, route, setting, env var or dependency.

Roadmap: none; ROADMAP.md is unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `in-app-assistant`: a retry without `stream_options`, and refusals that name the parameter.

## Impact

`internal/assistant` (`chat.go`, `provider.go`), `web/src/lib/assistantDevice/providers.ts`, `web/src/app/assistant/AssistantSettings.tsx`, their tests.
