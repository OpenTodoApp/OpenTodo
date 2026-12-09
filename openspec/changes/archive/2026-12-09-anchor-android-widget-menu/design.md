## Decisions

Use the bounds that Android RemoteViews supplies when sending the explicit widget menu intent. Position the menu using physical coordinates relative to its window and retain the existing flip and edge clamping. If a widget host omits the bounds, keep the actions accessible at the upper-right edge. A transparent outside-tap target dismisses the menu.

Only the menu needs a mutable pending intent. Its base intent fixes the activity, widget ID, title and action destinations. This change adds no dependency, new UI control, data field or network request.

## Emulator verification

On Android 15, the tapped button’s right edge and the menu’s right edge both measured 708 px. The menu opened 12 px below the button on a 2× density display. A background pixel sampled before and after the tap stayed the same in both themes.

[Light and dark menu comparisons in PR #2725](https://github.com/OpenTodoApp/OpenTodo/pull/2725)
