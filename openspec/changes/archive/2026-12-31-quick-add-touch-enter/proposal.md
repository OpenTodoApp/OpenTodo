## Why

On iPhone, Safari reports the on-screen keyboard's automatic capital (after a dictated or typed full stop) as `shiftKey` on Enter, so quick add opened the notes field instead of adding the task; the title stayed a draft and the person thought it was lost (#4149).

## What Changes

- On a touch screen where no hardware keyboard has been seen, Enter in quick add always adds, Shift or not; the command bar's Add mode does not add and open there either. With a keyboard, Shift+Enter keeps opening the notes.

## Impact

- `web/src/app/QuickAdd.tsx` (uses `touchOnly()` from `lib/keyboardLikely.ts`), its test; spec natural-language-capture.
