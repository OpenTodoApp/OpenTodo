## ADDED Requirements

### Requirement: Gateways that refuse usage reporting
When a provider refuses a Chat Completions request with HTTP 400 and an error whose `param` is `stream_options` or starts with `stream_options`, the server and the on-device assistant SHALL send the same request once more without `stream_options`, and SHALL keep that form for the rest of the turn or connection test; the answer then carries no token counts. Like the `max_tokens` and `reasoning_effort` retries, it happens at most once per turn, in any order with them, and does not use up a retry of a rate-limited or failed request. When a refused request is reported, its message SHALL name the parameter the provider's error names, as `(parameter <name>)`, only when the name is 1 to 64 letters, digits, `_`, `.`, `[` or `]`; the provider's own message SHALL never be shown. **Test connection** SHALL show the HTTP status beside the error's code. It needs no setting and reads no data, so it has no offline or convergence behaviour of its own.

#### Scenario: A gateway that refuses stream_options
- **WHEN** the owner tests a compatible endpoint that answers 400 `{"error":{"type":"invalid_request_error","param":"stream_options"}}` to a request with `stream_options`
- **THEN** the second request carries no `stream_options`, and **Test connection** passes

#### Scenario: Another refused parameter
- **WHEN** an endpoint answers 400 `{"error":{"message":"…","param":"tool_choice"}}` to every request
- **THEN** **Test connection** shows "the provider refused the request (parameter tool_choice) (provider_error, HTTP 400)", without the provider's message

#### Scenario: On the device
- **WHEN** an encrypted account's device set up with a compatible endpoint runs a turn and the endpoint refuses `stream_options`
- **THEN** the device sends the request again without it and the turn is answered
