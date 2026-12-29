## Decision

Load details when the status opens. Use the shared popover and its existing dismissal controls. Show the full error on screen, but copy only operational fields and confirm a successful clipboard write. Retry requests a sync immediately. Clear the open state on recovery so a later error starts closed.

## Verification

Exercise both sidebar layouts, copying, retry, recovery and a subsequent failure. Check that opening details preserves any Undo offer.
