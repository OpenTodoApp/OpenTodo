---
title: Your apps
summary: Move between OpenTodo, OpenTodo Family, OpenTodo Read and OpenTodo Wall from the foot of the sidebar.
audience: user
section: Guides
specs: [your-apps]
screens: [settings/your-apps]
order: 75
---
# Your apps

<picture><source srcset="images/your-apps-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/your-apps-light.webp" alt="Settings, Your apps, with OpenTodo Family and OpenTodo Read and their addresses, and their icons at the foot of the sidebar."></picture>

If you also use OpenTodo Family, OpenTodo Read or OpenTodo Wall, their icons are at the foot of the sidebar, above your name. Click one to open that app. On a phone they are at the foot of the menu, and in the narrow sidebar they stand above your picture. With OpenTodo alone there is nothing to see.

## Add an app

An app that adds itself is there as soon as you connect it to OpenTodo. To add one by hand, open **Settings → Integrations → Your apps**, choose the app, type its address and choose **Add**. Use the address you open it with, such as `https://read.example.com`.

The list is yours alone and is the same on all your devices. It holds up to 12 apps, so two homes can each have their own OpenTodo Family; the name you see when you point at the icon then ends with the address.

Importing an export does not bring the list back. A connected app adds itself again within a day.

## Remove an app

Choose the cross beside it in **Settings → Integrations → Your apps**. **Undo** brings it straight back. After that, an app that added itself does not come back, unless you add the same address again by hand. When you revoke the token an app uses, its icon goes too.

## What the server does with the addresses

It keeps them and gives them to the apps you connected, which can then link to each other. It never opens them itself. An app can add and change only its own address, and an AI assistant can add none. The routes are in [HTTP API](api.md#your-apps).
