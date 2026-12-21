# Design

**D1. A side table, not an entity.** `calendar_subscription_workspaces` holds the workspace of a shared subscription and has no op. It is a table because the migrations avoid `ALTER TABLE ADD COLUMN`, which SQLite cannot run twice. Subscriptions are server data that is fetched and cached by the server, and this stays so: nothing new syncs.

**D2. Membership is asked when reading.** The list and the events join the members of the workspace, for the reader and for the person who shared. So leaving, removal and a deleted workspace need no cleanup, and no path can forget one. The row may outlive a membership; it then means nothing, and joining again brings the calendar back.

**D3. The address is a credential.** School and bank calendars are protected by nothing but their URL. Everyone else gets the subscription with an empty `url` (always sent, so that older clients keep working), and error texts for them name no host.

**D4. Reach.** The subscription and events routes get `.Workspaces()`. The store asks who reads (`calfeed.Reader`, an account with its reach) instead of an account id, so that a caller cannot leave the reach out: for a limited token `user_id = ?` alone is never enough. The managed (calendar sync) part is skipped for such tokens. `policy_test.go` lists the new routes.

**D5. Duplicates.** Two members who subscribe to the same address and share it are two subscriptions, as they are today. Nobody can be told, since the address is secret.

**D6. Fetching** does not change: one subscription, one schedule, however many people read it. That is fewer requests than today.

**D7. Waking devices.** The event that tells devices to refresh their calendars goes to the members of the workspace, also when sharing starts or ends.

**D8. The assistant and free time** use the same store call, so shared calendars count as busy where they are free/busy today. Hidden ones too, as the spec already says.

**Interface budget.** One row, "Share with", in the form of a subscription, shown only when the person is in a workspace with others. No chrome above a list, no new destination, no shortcut. Someone else's calendar is listed below one's own, with the workspace's name and without actions.

**Size and memory.** No dependency. The events query gains one indexed join.
