# Design

**D1. Labels are one fact, last.** The facts keep their order (when, subtasks, repeat, project) and the labels follow as one fact, so the row keeps its limit of four (`MAX_ROW_FACTS`): with the check and the title at most six properties, inside the budget of seven (`docs/interface-guide.md`). No chrome row, scroll region, destination or shortcut is added. A task with all five facts drops its labels first; hiding Project or Date under Show on rows makes room. The fact shrinks with an ellipsis, as the project does, so a long list of labels never pushes the date off the row.

**D2. Shown by default, as on a desktop.** Show on rows shows every property until the person turns one off, and it is synced per list, so a phone-only default would make the same list read differently on two devices. Labels therefore appear on phone rows unless the list hides them; the person turns them off in the list's Display options (Show on rows, Labels).

**D3. Where.** `factsOf` in `web/src/phone/rowModel.tsx` takes the row's labels, the omitted label and the hidden properties; `PhoneTaskRow` passes what the list already gives `TaskRow` (`labels`, `omitLabel`, `hidden`), and `PhoneList` hands its rows the list's `hidden` as the desktop list does. No data model change, no dependency, no effect on image size or memory.
