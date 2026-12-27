## Why
Danish speakers already have a community interface translation, but Quick Add does not read Danish scheduling phrases. No existing roadmap item tracks Danish capture.

## What Changes
- Offer Dansk in the existing Quick Add language picker, independently of the interface language.
- Add Danish vocabulary for dates, times, repeats, reminders and deadlines in the web and Go parsers, with English still active.

## Capabilities
### Modified Capabilities
- natural-language-capture: Danish typed vocabulary and language selection.

## Impact
Only Danish opts into reading a day-part suffix after clock-cued dotted times in both parsers. No new dependencies, network requests, settings fields or UI catalog changes. The shared language list also makes Dansk available in the voice picker. Speech recognition depends on the selected engine; no engine changes are included.
