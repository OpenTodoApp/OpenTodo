# Design

## Context

Quick add is a pure grammar with one `Vocabulary` object per language. The web
parser reads `web/src/lib/nlp/vocab/<code>.ts`; generation folds the same words
into `internal/quickadd/vocab.json` for the Go parser and a date subset into
`internal/importer/nlpvocab.json`. Shared vectors keep both parsers equal.
Russian already has a shipped interface catalog, so adding `ru` to
`VOCABULARIES` also makes it appear in the existing quick-add language setting.

## Decisions

**D1. Russian uses the existing grammar without a special case.** The
vocabulary includes:

| Kind | Forms |
| --- | --- |
| Relative days | `сегодня`, `завтра`, `послезавтра`, `сегодня вечером` |
| Weekdays | nominative, date-case forms and common two-letter abbreviations |
| Months | nominative, genitive and common abbreviations |
| Relative dates | `через 3 дня`, `следующий понедельник`, `следующая неделя` |
| Times | `в 15:00`, `в полдень`, `в полночь` |
| Recurrence | `каждый понедельник`, `каждые 3 дня`, `ежедневно`, `после выполнения` |
| Reminders | `напомнить 30 минут заранее`, `напомнить завтра в 9:00` |
| Deadlines | `до пятницы`, `крайний срок пятница` |
| Planning | `когда-нибудь`, `сегодня вечером`, day parts and time sectors |

Russian inflects weekdays, months, units and ordinals. Every form the grammar
can meet after `в`, `до`, `через`, a count or an ordinal is listed explicitly.
Alternative: recognise only `завтра`. Rejected because listing Russian in the
language setting would imply the same date, time, recurrence and reminder scope
as the other bundled languages.

Russian reminder offsets use the existing amount-then-direction grammar
(`30 минут заранее`). The parsers need no language-specific branch or grammar
extension.

**D2. Ambiguous prepositions match only as part of a complete phrase.** Words
such as `в`, `до` and `по` do not become tokens by themselves. A title
keeps them unless the following words form a valid date, recurrence or reminder.
Shared negative vectors cover ordinary text containing these words.

**D3. The TypeScript vocabulary is the source.** `npm run nlp:vocab` writes the
Go quick-add copy, and the importer vocabulary test writes the import subset.
No parser fork or hand-edited generated entry is added.

**D4. A Russian speaker reviews the vocabulary before merge.** The local
prototype can exercise parser behavior, but it does not claim that its Russian
wording has human review. The change remains in progress until a reviewer reads
every phrase.

## Data and compatibility

There is no new field or stored format. A parsed date is the existing floating
due value, and recurrence remains canonical English. Older clients keep using
English because they do not bundle `ru`; stored tasks sync without re-parsing.

## Interface budget

No screen or control is added. The existing Languages for dates and times list
gets one entry, `Русский`, from the already shipped language name.

## Size and runtime

There is no dependency, network request, background work or persistent runtime
state. The vocabulary adds static strings to the lazy quick-add code and the Go
binary. Bundle and binary deltas are measured with the existing build tools.

## Risks

- Russian case and plural forms can be incomplete or unnatural; shared vectors
  protect behavior, while D4 requires human language review.
- Short weekday and month abbreviations can match ordinary words; only common
  calendar abbreviations are included, and negative vectors keep likely titles.
- A Russian word can overlap an English title only while Russian is active;
  English remains the final active vocabulary as before.
