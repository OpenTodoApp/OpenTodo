---
title: Outlook add-in
summary: "Turn an email into a task from Outlook on the web, Windows, Mac and phones: the add-in your own server offers, how to install it once, and what it reads, with the email text as an option."
audience: user
section: Reference
specs: [share-capture]
screens: []
order: 51
---
# Outlook add-in

**Add to OpenTodo** on an open email in Outlook makes it a task: the subject becomes the title, the sender starts the description, and the task links back to the message with the **Outlook** chip. The add-in comes from your own server, so there is nothing to find in Microsoft's store and no service in between.

## Install it once

1. In OpenTodo, open **Settings → Capture → Bookmarklet and extension** and choose **Download** next to **Outlook**. You get `opentodo-outlook.xml`, made for your server's address.
2. In Outlook, open the add-ins: on the web and in the new Outlook for Windows, **Apps** or **Get add-ins**; in classic Outlook for Windows, **File → Info → Manage Add-ins**; or go straight to [aka.ms/olksideload](https://aka.ms/olksideload). Choose **My add-ins → Add a custom add-in → Add from file** and pick the file.
3. Accept Outlook's prompt. The button appears on emails in Outlook on the web, Windows, Mac and, through your Microsoft account, on Outlook for iPhone and Android.

Classic Outlook for Windows can take up to a day to show an add-in installed this way. Installing it once covers every Outlook where you use the same mailbox.

**For an organisation:** a Microsoft 365 admin can upload the same file once in the Microsoft 365 admin center (**Settings → Integrated apps → Upload custom apps**) for everyone. Some organisations block custom add-ins for their users; then only an admin can add it.

Outlook only loads add-ins from an `https` address, so the download is offered only when you use OpenTodo over `https`.

## Use it

Open an email and choose **Add to OpenTodo** (on the toolbar, or under **…** or **Apps**). A window opens with the [capture screen](capture.md): change the line, pick a project, add a date with the usual [quick add words](quick-add.md), and **Save**. The window closes. The first time in a desktop Outlook, the window may ask you to sign in to your server.

The task's **Outlook** chip opens the message in Outlook on the web; `origin: outlook` lists every task saved this way, with those saved by the [browser extension](capture.md#browser-extension).

## What it reads

- The subject, the sender's name and address and the message's id, to build the link back.
- The message's plain text, but it goes into the task only if you tick **Add the email text** on the capture screen. That choice is off until you turn it on, and each device remembers it. The text is cut at 16 KB, travels to the capture window through Outlook itself, never in an address, and is forgotten if you cancel.
- Never the attachments. To keep an email with its attachments, forward it to your [Email to task](email.md) address instead.
- Nothing is sent to your server until you press **Save**; the add-in itself calls no API and holds no token.

Outlook requires every add-in to load Microsoft's `office.js` from Microsoft's own address; it is loaded only inside Outlook, by Outlook's pages. OpenTodo's server contacts nobody.

## Update or remove it

A new download keeps the same add-in id for your server, so adding it again replaces the old one. To remove it, open **My add-ins** in Outlook, find **OpenTodo** under **Custom add-ins** and choose **Remove**.

If your server's address changes, download the file again and add it again.
