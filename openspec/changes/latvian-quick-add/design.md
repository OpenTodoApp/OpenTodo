## Decisions
Use the existing typed Vocabulary contract and generated JSON for Go. Do not fork the parser or introduce a translation service. Include Latvian inflections used in dates and repeats; existing normalization handles diacritics. Latvian uses day-month numeric dates.

Quick-add language selection must not depend on SHIPPED: Latvian is a parser-only language. Supply its native display name through languageName without adding an interface catalog or changing interface language choices. Keep registry parity checks between web and Go, and test that Latvian stays out of SHIPPED.

## Alternatives
Requiring the full interface translation first adds unrelated work. A separate Latvian parser duplicates date and recurrence semantics and risks web/Go divergence. Both are rejected.

## Data, Offline and Convergence
Parsing stays pure and offline. Existing task creation stores resolved values through the same ops and sync rules. No schema or migrations change.

## Size and Interface Budget
No new dependencies, container services or mandatory configuration. Only vocabulary data increases bundle and embedded JSON size. No new screen, chrome, property, navigation destination, scroll region or shortcut; the existing language picker gains one choice.

## Verification
Run the common TypeScript/Go vectors, settings resolution and task-input conversion tests, build the web app, run Go tests and repository checks. Kārlis has reviewed the Latvian vocabulary and examples as a native speaker. Browser interaction and full CI status must be reported separately from parser tests.
