## Decisions

The web app stores the ordered actions in device storage and dispatches them through the existing row handlers. The frame reads the optional webSwipes flag on navigation. With a custom layout it hosts the same web list on Android and iOS, keeping the native frame. With the defaults it draws the native list as before. No page script, private database access or new op is needed.
