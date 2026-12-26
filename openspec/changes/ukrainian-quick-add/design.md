## Decisions
Reuse the existing Vocabulary contract, generated Go JSON and spoken tables. An optional spelled-count map is used only in count contexts and resolves the longest matching number phrase. The existing digit grammar is unchanged for languages without this map. Ukrainian uses day-month dates and accepts both через and за before a relative count. Keep ordinary quantities in task titles. Use the existing voice engine with uk-UA as the default regional tag; speech engine support is not guaranteed.

## Alternatives
A new Ukrainian parser or external translation service would duplicate semantics and break offline use and web/Go parity. Requiring the interface catalog would block users with an English UI. Neither is needed.

## Data, Offline and Convergence
Parsing remains pure and offline. The existing task writer stores resolved fields using ops; other clients do not reparse the original text. No schema changes.

## Size and Interface Budget
No new dependencies, screens, settings fields or mandatory configuration. The existing language picker gains a choice. First-load size and complete CI checks remain pending.
