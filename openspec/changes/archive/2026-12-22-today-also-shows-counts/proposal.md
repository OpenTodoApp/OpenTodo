## Why

With a saved view under Today’s **Also show**, the page lists its tasks but the Today widget, the briefing and Close the day did not count them, so the day looked smaller than it is (maintainer’s review of #3273).

## What Changes

- The Today widget lists the view’s tasks first, as the page does, and counts them.
- The briefing counts them as Today’s open tasks.
- Close the day counts them as planned; one Today does not list by date is on What moves and stays as it is unless a decision is chosen (as a task reopened on the Done step).
