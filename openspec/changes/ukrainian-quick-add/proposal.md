## Why
Ukrainian speakers need to capture tasks naturally without changing their interface language. This follows the existing parser-only language precedent and relates to translation issue #3496; no existing roadmap item specifically tracks Ukrainian capture.

## What Changes
- Add Ukrainian date, time, recurrence and reminder vocabulary in the browser and Go parsers, including spelled counts in temporal phrases.
- Add Ukrainian voice token normalization and uk-UA recognition fallback using the existing speech engine.
- Add shared vectors and documentation of supported phrases.

## Out of Scope
Interface catalogs (separate PR), guarantees about browser or server speech recognition, changes to speech providers, new dependencies and date grammar beyond the supported patterns. Native-speaker review of these new phrases is pending.

## Capabilities
### Modified Capabilities
- natural-language-capture: Ukrainian vocabulary independently of the UI.
- voice-capture: Ukrainian spoken tokens and recognition locale.

## Impact
No new routes, data fields, third-party requests, mandatory configuration or dependencies. Only grammar and vocabulary data change.
