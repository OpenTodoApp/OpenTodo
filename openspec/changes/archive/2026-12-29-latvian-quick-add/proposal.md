## Why
Latvian speakers should be able to capture tasks in Latvian while keeping their existing interface language. This extends the natural-language capture capability; no existing ROADMAP.md row specifically tracks Latvian.

## What Changes
- Bundle Latvian date, time, recurrence, reminder and deadline vocabulary in the web and Go parsers.
- Allow parser-only languages to have a native name in Capture settings without requiring an interface catalog.
- Pin Latvian behavior with shared parser vectors and document the supported phrases.

## Out of Scope
Latvian interface catalogs, emails, native-shell strings, voice token normalization, speech recognition guarantees, and natural-language constructions the existing grammar cannot express. The Latvian vocabulary and examples have been reviewed by Kārlis, a native speaker. Standalone parser-language support remains subject to maintainer approval.

## Capabilities
### Modified Capabilities
- natural-language-capture: Latvian vocabulary independent of interface translation.

## Impact
No dependencies, routes, environment variables, data fields or op-log format changes. Small bundled vocabulary increase only.
