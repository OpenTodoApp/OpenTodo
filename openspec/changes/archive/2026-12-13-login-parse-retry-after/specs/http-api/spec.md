## ADDED Requirements

### Requirement: Retry-After on the sign-in and quick-add limits
When `POST /api/v1/auth/login` is refused because the client address used up its window of failed sign-ins, and when `POST /api/v1/quick-add/parse` is refused because the account sent more than 60 requests in a minute, the 429 `rate_limited` answer SHALL carry `Retry-After` with the whole seconds until that window ends, at least 1. Nothing else about the limits changes: no op is written, and limits stay server state that is never synced.

#### Scenario: Sign-in limit
- **WHEN** an address sends its 11th failed sign-in within a minute
- **THEN** the answer is 429 `rate_limited` with a `Retry-After` between 1 and 60 seconds

#### Scenario: Quick-add parse limit
- **WHEN** an account sends its 61st parse request within a minute
- **THEN** the answer is 429 `rate_limited` with a `Retry-After` between 1 and 60 seconds, and a request after that many seconds is parsed
