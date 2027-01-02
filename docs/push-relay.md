---
title: Reminders on time on iPhone
summary: "How the closed iPhone app gets reminders on time, assignments and mentions: turn on the push relay, then each iPhone; what the relay sees, and how to run your own."
audience: user
section: Guides
specs: []
screens: [settings/iphone-push]
order: 85
---
# Reminders on time on iPhone

<picture><source srcset="images/settings-iphone-push-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/settings-iphone-push-light.webp" alt="Settings, Delivery channels, the iPhone app card with the switch Push through OpenTodo's relay."></picture>

The [iPhone app](ios-app.md) schedules your reminders on the phone. One set elsewhere while the app is closed can come late, and nothing else reaches a closed app. With the push relay your server wakes the phone in time.

It is off until two people say yes: the server's owner, and you on your iPhone.

## Turn it on

1. The owner opens **Settings → Notifications → Delivery channels → iPhone app** and turns on **Push through OpenTodo's relay**.
2. On the iPhone, open **Settings → Notifications** in the app and turn on **Deliver on time**. iOS asks to allow notifications if it has not yet.
3. Below it, turn on the [other kinds](assignment-notifications.md) you want on this iPhone, such as **Assigned to me** and **Mentions**.

Each iPhone decides for itself. Turning it off, signing out or changing server removes that iPhone. With the owner's switch off, your server stops contacting the relay.

## Why there is a relay

Apple wakes an app only for the holder of the app's key. Your server cannot have it, so it asks a small relay run by the OpenTodo project, `push.open-todo.app`, which asks Apple.

## Who sees what

| | Sees | Never sees |
| --- | --- | --- |
| The relay | your server's IP address, Apple's address of the iPhone when it registers, and for each wake a sealed code, the time, and whether to refresh, to show a reminder or another notice | tasks, titles, names, email addresses, accounts, which notice it is |
| Apple | the iPhone's address, and that OpenTodo woke it, with one fixed text | tasks, titles, your server's address |

- The iPhone never contacts the relay. It asks **your own server** what happened, and shows the title only if **Include task titles** is on. With [end-to-end encryption](e2ee.md) it shows none, unless **Show decrypted task titles** is on and the iPhone already has the reminder.
- The relay has no database and writes no address or code to its logs. It logs totals once a day. The counts that limit abuse live in memory and reset when it restarts.
- It runs on a server rented from Hetzner, which carries its traffic. Whoever runs the relay could, together with Apple, link a server's address to the iPhones it wakes.

## What to expect

- **A reminder rings once**: your server wakes the phone only for what it cannot know yet.
- **At most 4 reminders an hour and 24 a day** come this way on each iPhone. Beyond that, the phone's own schedule carries on.
- **Other notices are counted apart**, at most 12 an hour and 60 a day, so they never hold a reminder back. Your server keeps them for a day at most, until the iPhone fetches them.
- **Several due at once** come as one notification with their number; tapping it opens Today.
- **iOS decides about background refreshes**, and skips them in Low Power Mode or after you swipe the app away. Due reminders come anyway.

## Behind a login wall

Behind a login wall (Authelia, Cloudflare Access, basic auth) the notification comes on time with generic text. To see the task's name, let the wall pass `/api/v1/push/apple/due` and `/api/v1/push/apple/notices`. Those addresses answer only to the iPhone's own token.

## Run your own relay

Your own relay works only with an iPhone app you [build and sign yourself](ios-app.md#building-it). The program is `cmd/opentodo-push-relay`; `go doc` lists its settings. Point your server at it with [`OPENTODO_APPLE_RELAY`](self-hosting/configuration.md).
