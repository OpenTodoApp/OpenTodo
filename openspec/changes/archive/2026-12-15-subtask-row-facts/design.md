# Design: subtask-row-facts

## D1. Two facts, the row's words

The subtask line keeps its shape (checkbox, title, the nested progress, "After …", the move handle). Between the title and those marks come the labels, as `LabelChips` with one chip and "+n" (the line is 32 px and often narrow), then the do date as `ToneText` with the `calendar-days` icon, the words of `describeDue` and the tone of the due ladder (`ladderTone`), as in a list row. The title truncates first; the date never shrinks. Below 768 px the labels are left out, as a phone row keeps one cell (precision-phone D2): the title keeps its room and the date stays. A completed subtask shows neither, so the done part of the checklist stays quiet.

Data model: none; the labels come from the local label rows (`useLabels`). Bundle: no dependency, a few lines in the task detail chunk. Interface budget: no new chrome row, scroll region or shortcut; the subtask line is not a list row and its facts are the ones a list row shows.
