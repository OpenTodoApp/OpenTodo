## Context

The sidebar reads live tasks. The tab bar used a settled copy which could still refer to a workspace that was no longer open. The native frame used its default bar when the person had saved no custom places.

## Decisions

1. Read the tab counts from the active task snapshot. Filter the next timed task by the same archive, assignment and Today rules. Keep the existing workspace routing effects keyed by stable values.
2. Share the combined destinations and Calendar modes. Filter the bar by availability and order it as the sidebar orders its primary destinations. Send those places even when there is no personal override.
3. Refresh the active native tab when the places change without a navigation. A replacement keeps history intact. Discard a remembered Projects target outside the selected workspace.

## Risks

Changing tabs must preserve personal choices, the locked state and generic titles for encrypted accounts. Test the switch in both directions, including Calendar disappearing and an unchanged address.
