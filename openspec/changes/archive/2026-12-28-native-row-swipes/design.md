## Context

The web app owns the task model, permissions and device settings. Native lists subscribe to that model and send prepared intents back to the web engine.

## Decisions

1. Store validated, distinct choices on the device. Missing sides in the version 5 row contract keep legacy gestures. Explicit empty sides disable them. Keep the primary slot distinct so an unavailable action cannot promote a secondary action. A destructive choice always needs a tap.
2. Keep the hold menu, keyboard and reorder independent. Use the existing Android horizontal drag and snap-back animation, and iOS swipe actions. Handle cancellation and logical directions. The web engine supplies labels and scoped actions, runs the existing operations and shows pickers or the editor over the native list.
3. Only customized rows carry the additional fields. Limit each side to three actions and apply row action length limits. Prune new fields for older shells.

## Risks

A cached task can change or disappear before the intent arrives. Check the current task and edit permission in the web engine. Test large lists against the channel limit and verify an explicit confirmation gesture for Delete, including when it is the only choice.
