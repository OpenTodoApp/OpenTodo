# Design

## D1. One parse, the quick add's options

The lines call the same `parse` with the options `useParseContext` gives the list's quick add (languages, date order, week start, day parts, energy, sectors, links), so a line gives the same attributes in every field. A small hook, `useLineTokens`, holds what the line needs: the parse, the dismissed spans (rebased on every change), the chip Backspace highlights, the `@`/`&`/`~`/`!` suggestions and the conversion to a `QuickAddInput` (unknown `@names` become labels first, as in quick add). The full `QuickAdd` component is not reused: its tools, notes, voice, files and drafts do not belong on a line under a row.

## D2. The project is fixed

The parse gets no projects, so `#name` matches nothing; its "No project" miss is replaced by one dashed note in the chip row, not a button (there is no list to reopen): "A subtask stays in its parent’s project" on the subtask lines, "Stays in the project of the task above" on "Add task below". The caller passes the words (`projectFixed`), as only it knows which line it is. `projectId` is the parent's (or the anchor's) project, so `&name` resolves among that project's members. The suggestion list gets no projects.

## D3. Tints in LineField's copy

`LineField` already keeps an invisible copy of the text in the same grid cell to size the field. Given chips, the copy draws the text transparent with the tinted spans (`tintSegments`, the `.quick-add-tint` marks), and the field's background turns transparent so the tints show through; the copy then scrolls with the field past five lines. Without chips the copy is unchanged.

## D4. Creation

`createSubtask(parentId, input)` takes a title or a `QuickAddInput`: the parent's project and `parent_id` always win over the input. `createTaskAfter(anchor, after, input)` does the same with the anchor's project, parent and section. `createSubtaskFromLine` (#3326), which read the line once on Enter through `noteTasks.lineInputs`, goes: the line is read as it is typed, and `lineInputs` loses the `projects` option only it used. Both go through `createTask`, so reminders, time spent and links are planned in the same batch as the task, and a rule through its `recurrence` field as in quick add.

## D5. Chips on a touch screen

Under a list row the chips must not grow: the touch rule's 44 px minimum made each chip's × a 44 px box, so a line with four chips took three tall rows on a phone. The × stays 24 px and a transparent area around it (`::after`, `data-touch-exempt="hit-area"`) takes the tap, as `LabelChip`'s remove button does. This applies wherever `ParseChips` is shown (quick add's line, the title editors).

## D6. First load

The list's add lines and their parsing load with the first line that opens (`task-list/AddLine.tsx`, `SubtaskInput.tsx`), as "Add task below" already did, and the shell fetches them on idle so `a` opens the line without waiting.

## Interface budget

No new row, control or shortcut. Chips show under the line only while it holds a recognised token, as under the title editors. Two new strings, the notes of D2; the chips and suggestions reuse quick add's.
