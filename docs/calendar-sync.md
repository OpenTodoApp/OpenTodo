---
title: Calendar sync
summary: "Two-way sync with your own calendar: dated tasks become events in iCloud, Fastmail, Nextcloud, Google, Outlook, Microsoft 365 or any CalDAV calendar, and moving an event moves the task."
audience: user
section: Integrations
specs: [calendar-sync, calendar-feeds, calendar-event-edits, end-to-end-encryption]
screens: [settings/calendar-sync, calendar-sync/denied#access-blocked-or-app-not-verified, calendar-sync/authorization_failed#fix-a-failed-google-connection, calendar-sync/redirect_uri_mismatch#error-400-redirect_uri_mismatch, calendar-sync/base_url_mismatch#wrong-address-behind-a-proxy, calendar-sync/google_client_refused#google-refused-the-client-error-401-invalid_client, calendar-sync/scope_not_granted#calendar-permission-not-ticked, calendar-sync/caldav_api_disabled#the-caldav-api-is-not-enabled]
order: 33
---
# Calendar sync

Connect the calendar account you already use and OpenTodo writes your dated tasks into one of its calendars as ordinary events. Move an event to another time there, make it longer, rename it or delete it, and the task follows. Change the task in OpenTodo and the event follows. Other calendars of the same account can be shown next to your tasks in the calendar views.

It works with every calendar service that speaks CalDAV with an app password (iCloud, Fastmail, Nextcloud, Synology Calendar, Radicale, Baïkal, mailbox.org and others) with Google Calendar, and with Outlook.com and Microsoft 365 (work or school) calendars: see [Connect Microsoft Outlook](#connect-microsoft-outlook).

The server owner turns calendar sync on under **Settings → Integrations → Calendars → Sync**. Until then the panel says so and nothing is contacted.

## What syncs

| In OpenTodo | In your calendar |
| --- | --- |
| An open task due at 09:00 with an estimate of 45 minutes | An event from 09:00 to 09:45, titled like the task, with the notes as its description and a link to the task |
| A task due at a time without an estimate | A 30-minute event |
| A task due on a day without a time | An all-day event, only with **Include tasks without a time** on |
| A multi-day task, from its start date to its due date | One all-day event over those days, whatever **Include tasks without a time** says; a due time is not shown |
| A repeating task | One event for its next occurrence, titled with 🔁 before the task's title (the marker is ignored when the event is read back) |
| A completed, deleted or undated task | Its event is removed |

And back:

| In your calendar | In OpenTodo |
| --- | --- |
| Drag the event to another time or day | The task's due date and time change |
| Make the event longer or shorter | The task's estimate changes |
| Make it an all-day event | The task keeps the date and loses the time |
| Move, lengthen or shorten a multi-day task's all-day event | Its first day becomes the task's start date and its last day the due date; a due time stays |
| Make a multi-day task's event a timed event | The due date and time change as for any task; the start date and the multi-day setting stay, so the next check writes the all-day event again while the start is before the due date |
| Rename the event | The task is renamed |
| Delete the event | The task stays open without a date |

With **Include tasks without a time** off, an event you make all-day is removed from the calendar at the next check; the task keeps its date.

Only events OpenTodo wrote change tasks. Your other events never become tasks; the ones in the calendar tasks are written into, and in the calendars you also show, appear next to your tasks in the calendar views. They are read-only unless you turn on [Edit events in OpenTodo](#edit-your-calendars-events).

Tasks are written from 30 days back to a year ahead, the same tasks as the [task feed](calendar-feeds.md): your own and those of projects shared with you, outside archived projects. A zoned task (due 09:00 Europe/Berlin) keeps its zone; a floating task keeps its wall-clock time and is written in your calendar's time zone (for Outlook, your mailbox's time zone), so every calendar app shows the same time. OpenTodo reads that time zone when you connect the calendar; after you change it at your provider, use **Sync now** so OpenTodo picks it up.

## Connect a CalDAV calendar

1. Create an **app password** at your provider (your account password usually does not work, and should not be given to another server anyway):
   - **iCloud**: sign in at account.apple.com → **Sign-In and Security** → **App-Specific Passwords**. Server `caldav.icloud.com`, username your Apple Account email.
   - **Fastmail**: **Settings → Privacy & Security → Manage app passwords and access** → **New app password** with read and write access to calendars (CalDAV); a read-only one is enough to [only show calendars](#only-show-calendars). Server `caldav.fastmail.com`, username your full Fastmail address.
   - **Nextcloud**: **Settings → Security → Devices & sessions** → **Create new app password**. Server `https://cloud.example.com/remote.php/dav`, username your Nextcloud user name.
   - **Synology, Radicale, Baïkal, mailbox.org and others**: the CalDAV address your server documents, or just its host name.
2. Open **Settings → Integrations → Calendars → Sync** and choose **Connect CalDAV**.
3. Enter the server (an address, a host name, or your email address: OpenTodo then asks the domain's `/.well-known/caldav`), the username and the app password, and choose **Find calendars**. The password is stored on your server, outside the database and its backups, and is never shown again.
4. Choose the calendar to **write tasks into** and, if you like, other calendars to **also show in Day and Week**. Calendars that only hold to-dos are not offered; read-only calendars (holidays, shared calendars you cannot edit) can be shown but not written into.

A calendar of its own for tasks ("OpenTodo") keeps them easy to hide or recolour in your calendar app; your main calendar works too.

### Only show calendars

To see a private calendar next to your tasks without OpenTodo ever writing to the account, choose **None** under **Write tasks into**, then the calendars to **also show in Day and Week**. No task becomes an event, nothing in the account is created, changed or deleted, and a read-only app password is enough; **None** is already chosen when no calendar of the account can be written. The card then reads **Only shows calendars**. Events written before you chose **None** stay in their calendar, and moving them no longer moves the task; delete them there if you no longer want them. Choose a calendar again to go back to writing tasks.

## Choose which tasks sync

A connection writes all your dated tasks by default. To keep work tasks out of a personal calendar, open the connection's **Calendars** and under **Tasks from** choose **Only these** or **All except these**, then the workspaces, projects and Inboxes. A workspace stands for all its projects and its Inbox; a project for itself and its sub-projects; an Inbox for the tasks without a project in that workspace. With two connections, one per workspace, each calendar gets its own tasks.

At the next check after a change, the events OpenTodo wrote for tasks that left the choice are removed, and the tasks themselves stay as they are. Your own events are never removed. Changes you make in the calendar to an event of a task outside the choice are not applied to the task. Events never create tasks, so there is no question of where a new one would land.

### A calendar per project

To keep Work, Home and Trip in calendars of their own, open the connection's **Calendars**, choose **A calendar per project** under **Write to**, and pick a calendar for each project. A sub-project follows its parent unless it has a calendar of its own, and tasks without a matched project go to the calendar above. OpenTodo never creates calendars: make them in the calendar app first, then choose **Check now** so they show up. Moving a task to another project in OpenTodo moves its event at the next check. Moving an event to another calendar in the calendar app is read like deleting it from its calendar.

### Calendar colours

Calendars shown in Day and Week take their colour from the calendar service. To pick your own, open the connection's **Calendars** and choose a colour beside each calendar under **Also show in Day and Week**; **From the calendar** goes back to the service's. Your choice stays when the connection syncs again. A calendar the service gives no colour, such as Google's over CalDAV, gets a colour of its own instead of grey.

## Connect Google Calendar

With a Google client set up by the server owner, choose **Connect Google**. Google asks you to sign in and to allow OpenTodo to see and edit your calendars, then sends you back to the panel to choose the calendars. Leave the calendar permission ticked: without it Google gives OpenTodo nothing to sync. You can remove the access at any time at myaccount.google.com/permissions; the connection then asks you to **Reconnect**.

When Google does not connect, the panel names the cause and links to the matching part of [Fix a failed Google connection](#fix-a-failed-google-connection).

### Set up the Google client (server owner)

Google only lets a server use its calendar API with an OAuth client that belongs to whoever runs the server, so each server owner creates their own, once. It takes about ten minutes and a Google account. The steps follow the Google Cloud console as of November 2026, where the OAuth settings are grouped under **Google Auth Platform** (older guides call the same pages **APIs & Services → OAuth consent screen** and **Credentials**).

1. **Create a project.** Open console.cloud.google.com, choose the project picker at the top of the page, then **New project**. Name it (for example "OpenTodo") and choose **Create**. Make sure the new project is selected in the picker for every step below.
2. **Enable the CalDAV API.** Open **APIs & Services → Library**, search for **CalDAV API** and choose **Enable**. It must be the **CalDAV API**: the **Google Calendar API** is a different API and is not the one OpenTodo uses.
3. **Start Google Auth Platform.** Open **Google Auth Platform** (in the menu, or search for it at the top). When it says that Google Auth Platform is not configured yet, choose **Get started** and fill in its pages:
   - **App information**: an **App name** people will see when they connect (for example "OpenTodo") and a **User support email**. **Next**.
   - **Audience**: **External** (choose **Internal** only if everyone who connects is in your own Google Workspace organisation). **Next**.
   - **Contact information**: your email address. **Next**.
   - **Finish**: agree to the Google API Services User Data Policy, **Continue**, then **Create**.
4. **Add the calendar scope.** Open **Data Access → Add or remove scopes**. Under **Manually add scopes**, paste `https://www.googleapis.com/auth/calendar`, choose **Add to table**, tick it, then **Update** and **Save**. Google lists it under **Your sensitive scopes**.
5. **Add test users.** A new External app is in the **Testing** status. Open **Audience** and, under **Test users**, choose **Add users** and enter the Google address of everyone who will connect, yourself included, then **Save**. Only these people can connect while the app is in Testing.
6. **Publish for lasting access.** In Testing, Google ends each person's access after 7 days and they have to reconnect. For access that lasts, open **Audience** and, under **Publishing status**, choose **Publish app** and confirm. A published app that has not been verified by Google shows "Google hasn't verified this app" when people connect (they choose **Advanced**, then **Go to** the app) and is limited to 100 people; Google's verification removes both, and is optional for a server that only you and people you know use.
7. **Create the OAuth client.** Open **Clients → Create client**. **Application type**: **Web application**; **Name**: anything (only you see it). Under **Authorized redirect URIs**, choose **Add URI** and paste the address shown in **Settings → Integrations → Calendars → Sync → Google client**, which is `https://<your server>/api/v1/calendar-sync/google/callback`. It must match exactly: the same `https` or `http`, the same host name and port, no slash at the end. Leave **Authorized JavaScript origins** empty. Choose **Create**.
8. **Copy the client ID and secret.** Google shows the **Client ID** and the **Client secret** once, in the dialog that follows **Create**; copy both, or choose **Download JSON**. Google does not show the secret again: if you lose it, open the client, add a new secret and delete the old one.
9. **Paste them into OpenTodo.** In **Settings → Integrations → Calendars → Sync**, choose **Set up** next to **Google client** and paste the client ID and the client secret. The secret is stored in `<data>/secrets/calendar-sync.json`, never in the database, and is never shown again. **Connect Google** now appears for everyone on the server.

Instead of the panel, you can set `OPENTODO_GOOGLE_CLIENT_ID` and `OPENTODO_GOOGLE_CLIENT_SECRET` (or `OPENTODO_GOOGLE_CLIENT_SECRET_FILE`, a file that holds it). Both are optional; when set, they replace the panel's values, which then cannot be changed there.

### Fix a failed Google connection

#### Error 400: redirect_uri_mismatch

Google shows this on its own page when the address OpenTodo sends it back to is not in the client's **Authorized redirect URIs**. Copy the address from **Settings → Integrations → Calendars → Sync → Google client** and add it to the client exactly as shown (**Google Auth Platform → Clients**, the client, **Authorized redirect URIs**), then **Save**. Google can take a few minutes to apply it. If the address shown starts with `http://` or names an internal host while people open OpenTodo at an `https://` address, see [Wrong address behind a proxy](#wrong-address-behind-a-proxy).

#### Wrong address behind a proxy

Behind a reverse proxy, OpenTodo cannot always tell the address people open it at, and would send Google an internal or `http://` address. The panel then refuses to start and says that Google would return to another address. Set `OPENTODO_BASE_URL` to the address people open OpenTodo at (for example `https://todo.example.com`) and restart the server; the redirect address in the panel follows it. Register that address with Google as in step 7, and open OpenTodo at it when you connect.

#### A server only on your own network or Tailscale

Google never contacts your server: it only sends your browser back to it, and OpenTodo then calls Google itself. So the server need not be reachable from the internet, but Google accepts only a redirect address with `https` and a public domain name: not an IP address, not `http`, and not a name like `todo.local` or `nas.home`. With Tailscale, turn on HTTPS for your tailnet and open OpenTodo at its name, such as `https://nas.your-tailnet.ts.net`. Set `OPENTODO_BASE_URL` to that address, restart, and register the redirect address the panel then shows (step 7). Connect from a device on the tailnet.

#### Access blocked or app not verified

- **"Access blocked: … has not completed the Google verification process"** (Error 403: access_denied): the app is in Testing and your Google address is not one of its test users. The server owner adds it under **Google Auth Platform → Audience → Test users** (step 5), or publishes the app (step 6).
- **"Google hasn't verified this app"**: the app is published but not verified. Choose **Advanced**, then **Go to** the app, if you trust the server owner.
- **Declined**: choosing **Cancel** at Google, or not allowing the calendar permission, returns to the panel with nothing connected. Connect again and allow it.

#### Calendar permission not ticked

Google's consent page lets you untick each permission. Without the calendar permission OpenTodo has nothing to sync, so the panel says so and connects nothing. Choose **Connect Google** again and leave the calendar permission ticked.

#### The CalDAV API is not enabled

Google accepted the sign-in but its CalDAV service refused OpenTodo: the CalDAV API is not enabled in the server owner's project, or it was enabled in another project than the client's. The server owner enables it (step 2) in the same project as the OAuth client; after a few minutes, connect again.

#### Google refused the client (Error 401: invalid_client)

Google did not accept the client ID or secret: they were mistyped, the secret was replaced, or the client was deleted. For an unknown client ID, Google shows its own page: "The OAuth client was not found". The client ID ends in `.apps.googleusercontent.com`; OpenTodo refuses any other value. The server owner pastes the current client ID and a valid secret into **Google client** (steps 8 and 9).

#### Access ends after 7 days

While the app is in **Testing**, Google ends each person's access 7 days after they connect, and the connection asks to **Reconnect**. Reconnect to get another 7 days; for access that lasts, the server owner publishes the app (step 6) and everyone reconnects once.

## Connect Microsoft Outlook

Outlook.com, Hotmail and Live accounts and Microsoft 365 work or school accounts connect through Microsoft Graph. With a Microsoft client set up by the server owner, choose **Connect Microsoft**. Microsoft asks you to pick an account and to allow OpenTodo to read your profile, read and write your calendars and read your mailbox settings (for your time zone), then sends you back to the panel to choose the calendars.

- **A work or school account** may need your organisation's approval first. The panel then says that your organisation's administrator must approve OpenTodo: ask your IT department to grant admin consent to the app, then connect again.
- **Times** follow your Outlook time zone (**Settings → Account → Language and region** in Outlook on the web). Floating tasks and all-day tasks are written in it. When Microsoft does not say which zone your mailbox uses, times are written in UTC and the card says so.
- **Your own events** are never changed: OpenTodo marks the events it writes with a hidden property, and only those follow tasks.
- **Removing the access**: at account.microsoft.com → **Privacy → Apps and services** (personal accounts) or myaccount.microsoft.com → **Apps** (work or school). The connection then asks you to **Reconnect**.

### Set up the Microsoft client (server owner)

Microsoft only lets a server use Microsoft Graph with an app registration that belongs to whoever runs the server, so each server owner creates their own, once. A Microsoft account (a free personal one works) is enough.

1. Sign in at entra.microsoft.com (or portal.azure.com → **Microsoft Entra ID**) and open **App registrations → New registration**.
2. Name it (for example "OpenTodo") and choose who can connect:
   - **Accounts in any organizational directory and personal Microsoft accounts**, for everyone: keep the tenant `common`.
   - **Personal Microsoft accounts only**: set the tenant to `consumers`.
   - **Accounts in any organizational directory**: set the tenant to `organizations`.
   - **Accounts in this organizational directory only**: set the tenant to your directory's tenant ID (a GUID) or its domain, such as `contoso.onmicrosoft.com`.
3. Under **Redirect URI**, choose the platform **Web** and enter the address shown in **Settings → Integrations → Calendars → Sync → Microsoft client**, which is `https://<your server>/api/v1/calendar-sync/microsoft/callback`. It must be the address people open OpenTodo at; set `OPENTODO_BASE_URL` when the server runs behind a proxy.
4. **API permissions → Add a permission → Microsoft Graph → Delegated permissions**: add `offline_access`, `User.Read`, `Calendars.ReadWrite` and `MailboxSettings.Read`. In an organisation that does not let people consent to apps themselves, an administrator chooses **Grant admin consent**.
5. **Certificates & secrets → Client secrets → New client secret**. Note its **expiry date**: Microsoft ends a client secret after at most 24 months.
6. Copy the **Application (client) ID** from **Overview** and the secret's **Value** (not its ID) into **Microsoft client** in the panel, with the tenant from step 2. The secret is stored in `<data>/secrets/calendar-sync.json`, never in the database, and is never shown again.

When the secret expires or is deleted, Microsoft refuses it: every Microsoft connection stops, and the Microsoft client form says when Microsoft refused the secret. Create a new secret and save it in the form, and the connections resume within a minute.

Instead of the panel, you can set `OPENTODO_MICROSOFT_CLIENT_ID` and `OPENTODO_MICROSOFT_CLIENT_SECRET` (or `OPENTODO_MICROSOFT_CLIENT_SECRET_FILE`, a file that holds it), and `OPENTODO_MICROSOFT_TENANT`. All are optional; when the id and a secret are set, they replace the panel's values, which then cannot be changed there.

National clouds (Microsoft 365 GCC High, DoD, operated by 21Vianet), certificate credentials and Exchange servers on your own premises are not supported. Without a Microsoft client, you can still subscribe to your [task feed](calendar-feeds.md) in Outlook (**Add calendar → Subscribe from web**) and add your Outlook calendar's published address as an [other calendar](other-calendars.md); both are read-only.

## Edit your calendar's events

Turn on **Edit events in OpenTodo** in a connection's **Calendars** dialog to change its events where you see them in Day and Week:

- **Move** an event to another time or day, or onto the day's all-day row; **resize** it by its upper or lower edge.
- **Rename** it, change its date and times, or **delete** it from its popover. Every change shows a toast with **Undo**; a delete waits 8 seconds before it is sent, so Undo cancels it.
- With the keyboard: select it with <kbd>j</kbd> and <kbd>k</kbd>, move it with the arrows, change its end with <kbd>Shift</kbd>+<kbd>↑</kbd>/<kbd>↓</kbd> and its start with <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>↑</kbd>/<kbd>↓</kbd>, and delete it with <kbd>Delete</kbd>. See [keyboard shortcuts](keyboard.md).

The change is written to your calendar at once, with the event's own time zone: dragging a meeting kept in Berlin time while you are in Lisbon writes the matching Berlin time. Only the title, the start and the end change; reminders, the description and everything else of the event stay as they are. It is off for every connection until you turn it on, and turning it on asks for no new permission.

These events stay read-only, and their popover says why:

- **Repeating events** (the series and each of its occurrences), for now.
- **Events with guests**, so OpenTodo never sends invitations or updates to other people.
- **Events someone else organised**, even without guests.
- Events of **calendars you cannot edit** (a calendar shared with you to read, a holidays calendar), and of [subscribed calendars](other-calendars.md).
- Events OpenTodo wrote for tasks: they behave as tasks.

Right after an upgrade, an event becomes editable once the next check has read its calendar.

**Your calendar is the truth.** A change is written only if the event is still the version you saw. If it was changed in another app in the meantime, nothing is written: the event goes back to how your calendar holds it and a message says your edit was not applied. Do it again on the fresh event. An event deleted in the calendar disappears with a message.

**Offline**, your changes are kept on the device, drawn as saving, and sent once it is back online, one request per event however many times you moved it. A change the calendar refuses is undone with the reason. A change that fails while you are online (the calendar does not answer) shows **Not saved to your calendar** in its popover with **Retry** and **Discard**.

### Let assistants edit events

**Let assistants edit events**, below it and off by default, lets an AI assistant with [changes allowed](mcp.md#letting-an-assistant-make-changes) move and rename this connection's editable events with `update_calendar_event`. Assistants cannot delete events. An event an assistant changed says **Changed by** with the assistant's token name in its popover, with **Undo**, for 30 days or until you change it yourself. Undo is refused when the event changed in your calendar since. Tokens limited to [chosen workspaces](mcp.md#a-token-for-some-workspaces) cannot read or change calendar events at all.

## When changes travel

The server checks each connected calendar every 5 minutes, and about 20 seconds after you change a task's date, time, length, title or notes. **Sync now** on the connection card runs a check at once and also finds calendars you added to the account. Changes made in OpenTodo on a device that is offline travel once the device syncs.

Each check reads the calendar first and writes to it second. When the same task was changed on both sides since the last check, **the newer change wins**: the event's last-modified time against the task's last change. A task that wins is written over the event; an event that wins changes the task. Changes of the task made on a device that syncs later still win over the calendar's by their own time, and the next check writes them to the calendar.

Changes made from the calendar appear in a task's history as "calendar sync".

## The connection card

Each connection shows its state first: **Choose a calendar**, **Waiting** for the first check, **Up to date** with the time of the last check, **Failed** with the reason and the last success, **Reconnect** when the server refused the password, the calendar refused to save a task (the app password may only read: give it write access to calendars), or Google's or Microsoft's access was removed, or **Stopped** when the calendar tasks are written into no longer exists or can no longer be written, or when Microsoft refused the server owner's client secret. Below: the account, where tasks go (or **Only shows calendars**), how many calendars are shown, and what the last check did.

While a connection is **Failed**, **Reconnect** or **Stopped**, Day, Week, Month and Today's agenda say so above the calendar, for example "Fastmail hasn’t synced since 17:02"; choose it to open this card.

A failed check is retried after 5 minutes, then after twice as long each time, up to 6 hours. When the calendar asks to wait (Microsoft's throttling), the next check waits at least as long as it asks. **Reconnect** takes a new app password, or signs in with Google or Microsoft again.

Deleting a connection removes its password or Google or Microsoft access from the server and stops all syncing. Your tasks stay as they are, and the events already written stay in the calendar as ordinary events; delete them there if you no longer want them. Choosing another calendar to write into leaves the events in the previous one in the same way.

## End-to-end encryption

The server cannot read an encrypted account's titles and notes. With encryption on, events are titled "Encrypted item" and carry no description, and a title changed in the calendar is not applied to the task. Dates, times and lengths still sync both ways.

## Limits

- Up to 3 calendar accounts per person; one calendar to write into and up to 10 shown per account.
- Up to 200 events written or removed per check; the rest follows about 20 seconds later.
- No answer from a calendar server is read past 4 MB, so a large calendar is read in pieces. A calendar's events (about two months back to thirteen months ahead) are asked for in one request; when the answer would be larger, the server asks for each half of that time instead, down to single days, and reads a day that is still too large event by event in batches of up to 50. When the list of changes is too large (the first sync of a calendar with years of history, for example), only the events OpenTodo wrote are read back, and the next checks read only what changed since. Only a single event over 4 MB stops the sync, with "The calendar server sent more than 4 MB at once". There is no setting for the limit.
- Repeating tasks are written as their next occurrence, not as a series. Alarms, attendees and invitations are not written.
- Up to 600 event changes an hour per person from OpenTodo; titles up to 500 characters.
- Moving an event of a task you may only view in a shared project is undone: the next check writes the task's time back (for a multi-day task, its start and due dates).
- Calendar sync is refused on a public demo instance.

## Tested servers

Calendar sync is tested against an in-process CalDAV server and recorded Google responses. This table is what was run against the real service, following the [verification script](caldav-verification.md#calendar-sync):

| Server | Connect | Task to event | Move or resize back | Delete back | Incremental sync |
| --- | --- | --- | --- | --- | --- |
| iCloud | not verified (2026-11-11) | not verified (2026-11-11) | not verified (2026-11-11) | not verified (2026-11-11) | not verified (2026-11-11) |
| Fastmail | not verified (2026-11-11) | not verified (2026-11-11) | not verified (2026-11-11) | not verified (2026-11-11) | not verified (2026-11-11) |
| Nextcloud 30 | not verified (2026-11-11) | not verified (2026-11-11) | not verified (2026-11-11) | not verified (2026-11-11) | not verified (2026-11-11) |
| Google Calendar | not verified (2026-11-11) | not verified (2026-11-11) | not verified (2026-11-11) | not verified (2026-11-11) | not verified (2026-11-11) |

"Not verified" means nobody has run that step against the real service yet; the guide does not claim it works there.

## What the server contacts

Only the calendar servers people typed, under the same private-network rule as webhooks (a server on your own network needs **Allow private network targets** in **Settings → Integrations → Webhooks**), Google's sign-in and CalDAV addresses when a Google client is set up and someone connects Google, and Microsoft's sign-in (`login.microsoftonline.com`) and Microsoft Graph (`graph.microsoft.com`) when a Microsoft client is set up and someone connects Microsoft. Requests to Microsoft never follow redirects. Nothing is contacted while the owner switch is off. See also [Calendar apps (CalDAV)](caldav.md) for the other direction: OpenTodo as a CalDAV server for to-do apps.
