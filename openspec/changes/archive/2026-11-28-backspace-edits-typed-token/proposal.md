# Backspace edits a token being typed

## Why

Issue #2219: in quick add, after typing `@err`, `#Home`, `+30m` or `p1`, Backspace takes three presses to delete one character. The token already reads as a chip, so the keyboard dismissal ("Dismiss and escape parsed tokens") claims Backspace: the first press highlights the chip, the second dismisses it, only the third deletes. While the person is still typing the token, often with its suggestion list open, Backspace has to edit the text.

## What Changes

- With the caret right after an attribute token (`#project`, `@label`, `p1`–`p4`, `+duration`, `spent/estimate`, `~energy`) and no space after it, Backspace deletes a character, as in any text field.
- After a space, or after a phrase (a date, a recurrence, a reminder, a link), the two presses still highlight and dismiss the last chip. The chip's dismiss control is unchanged.

## Out of scope

- The phone sheet's layout and the suggestion lists themselves; the `#` and `@` lists keep their keys.
- Any parse, op or sync change. No ROADMAP.md item: a bug fix. No new field, route, string or environment variable.
