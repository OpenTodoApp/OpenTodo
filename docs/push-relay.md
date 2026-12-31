---
title: Reminders on time on iPhone
summary: "How the iPhone app gets reminders on time while it is closed: turn on the push relay for your server, then on each iPhone; what the relay sees, and how to run your own."
audience: user
section: Guides
specs: []
screens: [settings/iphone-push]
order: 85
---
# Reminders on time on iPhone

<picture><source srcset="images/settings-iphone-push-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/settings-iphone-push-light.webp" alt="Settings, Delivery channels, the iPhone app card with the switch Push through OpenTodo's relay."></picture>

The [iPhone app](ios-app.md) schedules your reminders on the phone, without push. One you set on another device while the app is closed can come late, because the phone hears of it only at its next background refresh. With the push relay your server can wake the phone in time.

It is off until two people say yes: the server's owner, and you on your iPhone.

## Turn it on

1. The owner opens **Settings → Notifications → Delivery channels → iPhone app** and turns on **Push through OpenTodo's relay**.
2. On the iPhone, open **Settings → Notifications** in the app and turn on **Deliver on time**. iOS asks to allow notifications if it has not yet.

Each iPhone decides for itself. Turning it off, signing out or changing the server removes that iPhone. When the owner turns the switch off, your server stops contacting the relay, and reminders go on as before.

## Why there is a relay

Apple wakes an app only for the holder of the app's key. Your server cannot have it, so it asks a small relay run by the OpenTodo project, `push.open-todo.app`, which asks Apple.

## Who sees what

| | Sees | Never sees |
| --- | --- | --- |
| The relay | your server's IP address, Apple's address of the iPhone when it registers, and for each wake a sealed code, the time, and whether to refresh or to show a reminder | tasks, titles, names, email addresses, accounts |
| Apple | the iPhone's address, and that OpenTodo woke it, with one fixed text | tasks, titles, your server's address |

- The iPhone never contacts the relay. When a reminder is due, the app asks **your own server** what it is, and shows the title only if **Include task titles** is on. With [end-to-end encryption](e2ee.md) the server cannot read titles, so the notification says only that something is due, unless **Show decrypted task titles** is on and the iPhone already has the reminder.
- The relay has no database and writes no address or code to its logs. It logs totals once a day. The counts that limit abuse live in memory and reset when it restarts.
- It runs on a server rented from Hetzner, which carries its traffic. Whoever runs the relay could, together with Apple, link a server's address to the iPhones it wakes.

## What to expect

- **A reminder rings once.** The phone's own schedule stays; your server wakes the phone only for what the phone cannot know yet.
- **At most 4 reminders an hour and 24 a day** come this way on each iPhone. Beyond that, and when the relay cannot be reached, the phone's own schedule carries on.
- **Several due at once** come as one notification with their number; tapping it opens Today.
- **iOS decides about background refreshes.** It skips them in Low Power Mode, with Background App Refresh off, or after you swipe the app away. Reminders that are due come anyway.

## Behind a login wall

If a login wall stands in front of your server (Authelia, Cloudflare Access, basic auth), the notification comes on time but says only that something is due. To see the task's name, let the wall pass `/api/v1/push/apple/due`. That address answers only to the iPhone's own token.

## Run your own relay

Your own relay works only with an iPhone app you [build and sign yourself](ios-app.md#building-it). The program is `cmd/opentodo-push-relay`; `go doc` lists its settings. Point your server at it with [`OPENTODO_APPLE_RELAY`](self-hosting/configuration.md).
