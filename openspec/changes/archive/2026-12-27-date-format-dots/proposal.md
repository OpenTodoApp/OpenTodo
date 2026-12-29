# Proposal

## Why

Issue #3733: a person who wants `dd.MM.yyyy` gets it only from the German (or another dotted) interface language's `system` format. Switching the interface to English changes the dates, and **Day-month** writes `27/12/2026`, so the format they need is missing from the list. Language and date format should be separate choices.

## What Changes

- A new date format value `day-month-dots`: day-month order with numeric dates written `27.12.2026`, whatever the interface language. Settings lists it as a second **Day-month** with its sample (`Day-month (27.12.2026)`), so no new text is needed.
- Quick add and date fields read numbers day first, as for `day-month`; note template and routine `{{date}}` placeholders write the date with dots (order `D.M` in `internal/templatelib` and `web/src/lib/noteTemplateFill.ts`, shared vectors).

Not **BREAKING**: the value travels in the existing `user_prefs.date_format` string; clients that don't know it read it as `system` (existing rule).

Roadmap: none; ROADMAP.md is unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `date-time-preferences`: a fifth date format value.

## Impact

`web/src/lib/dates.ts`, `types.ts`, `userPrefs.ts`, `nlp/settings.ts`, `noteTemplateFill.ts`, `noteTemplates.ts`, `app/DateTimeSettings.tsx`; `internal/templatelib`, `internal/quickadd/account`; `docs/settings-app.md`.
