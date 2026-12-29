## Why

Circles show in the order they were made, with no way to change it, and People always
opens on Everyone, so someone who lives in Circles chooses it on every visit (#3935).
Under each face the name is left-aligned under a centred circle, which looks off when
many names are shown (#3934).

## What Changes

- Move up and Move down in a circle's menu (its existing `position` field).
- People opens on the view last chosen on this device; no new setting.
- Names and "how long" under the faces in Circles are centred.

Out of scope: dragging circles, ordering people inside a circle, a default-view
setting. Advances no ROADMAP.md item.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `people`: new requirement "Circles in the user's order".

## Impact

`web/src/lib/circleActions.ts` (`moveCircle`), `web/src/app/people/Circles.tsx`,
`peopleViewStore.ts` (device key `opentodo.people.view`). No new field (circle
`position` exists), op, route or string.
