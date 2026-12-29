## Decisions
Use the existing vocabulary and generated Go JSON rather than a separate parser. Danish uses day/month order and `kl. halv 4` means 03:30, as in Swedish and Dutch half-hour phrases. Guard short weekdays from being read in ordinary title text. `senest` follows the existing distinction between deadlines and due times. Recurrence still uses the shared English storage syntax.

## Data, Offline and Convergence
Both parsers resolve the typed input locally. Quick Add stores the resolved fields through existing operations; synchronized tasks do not reparse titles on other devices.

## Size and Interface Budget
The vocabulary is a lazy web chunk, with no new first-load vocabulary, dependency, screen or setting. The existing picker gains one choice.
