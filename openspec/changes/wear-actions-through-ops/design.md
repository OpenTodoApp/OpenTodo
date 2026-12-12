## Decisions

1. The Android worker keeps the ordered Wear queue. It gives the background WebView one pending command through the origin-scoped bridge. The URL only signals the kind of run. Task fields and check-in details stay out of request URLs. The existing background reply carries the command ID and result.
2. The web engine validates the write and uses the existing task and habit operations. A device-local receipt commits in the same IndexedDB transaction as the operations. A retry of an acknowledged request does not replay the write after a later edit. Work data queued by older builds is translated to the same engine commands. An older web build cannot acknowledge the new action. Unavailable sessions or engines get bounded retries and the existing failure notification.
3. The seed broadcast has no in-repo caller. Remove the receiver and its manifest source, including for debug. Tiles retain the existing AndroidX future adapter in place of full Guava.

No op schema fields, routes, dependencies, screen controls, or server runtime costs are introduced.
