---
title: "Settings: You"
summary: The You group of Settings holds your profile, security with sign-in, sessions, encryption and recent activity, invitations, how you work, and the mode, theme, density, layout and how tasks open.
audience: user
section: Guides
specs: [appearance-preferences, account-profile]
screens: [settings/account#account, settings/appearance#appearance, settings/session#account, settings/linked-accounts#account]
order: 141
---

# Settings: You

<picture><source srcset="images/settings-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/settings-light.webp" alt="Settings with the Account page open: the profile, how you work, and Security, Language and region and Invitations below."></picture>

The **You** group of [Settings](settings.md) holds your account and how the app looks for you.

## Account

One page: your profile (initials, name, email and role) and [how you work](#how-you-work). **Security**, **Language and region** and **Invitations** open from it.

- **Security** has these cards:
  - **Session**: **Sign out here** removes your tasks from this device; changes not yet sent are uploaded first, and the app asks you to confirm. **Sign out everywhere** signs out every [device](device-sign-in.md) and revokes tokens, app passwords and connected AI apps.
  - **Password**: **Change password** opens the form. See [Account security](account-security.md#change-your-password).
  - **Two-factor authentication**: a code from your phone on top of your password. The badge shows whether it's on, and the card warns when only a few recovery codes remain. See [Two-factor authentication](two-factor.md).
  - **Passkeys**: sign in with your fingerprint, face or device PIN. See [Account security](account-security.md#sign-in-with-a-passkey).
  - **Linked accounts**: connect a single sign-on login, if your server offers one. If the owner turned it on, your picture at the provider becomes your profile picture when you sign in or link; a picture you upload yourself is never replaced, and one you remove is not fetched again. See [Single sign-on](self-hosting/sso.md#profile-pictures-from-the-provider).
  - **End-to-end encryption**: encrypt your task text on your devices, and keep its recovery key. See [End-to-end encryption](e2ee.md).
  - **Recent activity**: sign-ins and token changes from the last 90 days.
- **Invitations**: answer people who asked to add you to a project or workspace.

## How you work

**How you work** chooses how much the app shows [Open Loops](method/overview.md): **Simple lists**, **Lists with method hints** or **Full Open Loops method**; see [Set up in ten minutes](method/set-up.md). **Manage features** opens [Settings → Features](settings-features.md), where the optional features are turned on or off.

## Appearance

Sample tasks preview your choices. Settings follow your account offline too, except those marked **This device**. **Sidebar** and **Task details** open **Layout**.

- **Own colours**: [for this device only](themes.md#one-device).
- **Mode** follows your device by default (**System**). Choose **Light** or **Dark** to fix it.
- **Theme** sets [colours](themes.md) separately for light and dark.
- **Accent**: the colour of buttons, links and selected items: **Emerald** (the default) to **Graphite**, or [**Custom**](custom-accent.md). On a phone the tiles are one scrollable row.
- **Density**: **Comfortable** (the default) or **Compact**, which makes task rows, group headers and the sidebar tighter. On a touch screen every target stays full size in both.
- **Task rows and priority circles**: [row appearance](row-layouts.md).
- **Text size**: on this device only.
- **Swipe left** and **Swipe right** take up to three actions: swipe partway to choose, fully for the first. **Delete** needs a tap.
- **Show full task titles**: long titles wrap instead of ending with **…**.
- **Haptic feedback**: a tick on completion, drags, switches and failures. On by default where supported.
- **Task completion sound**: one short cue per completion action, off by default. Phone apps respect Silent mode.
- **Open tasks** (Task details): **In a side panel** (the default), **As a page**, or **In a dialog**, both from 1024 px wide. See [The task page](task-panel.md#open-tasks-beside-the-list).
- **Layout**, the sidebar: numbers on every list or only on Inbox and Today, the order of the main destinations, and which **More** destinations sit next to them. See [Sidebar counts and order](sidebar-counts-and-order.md).
- **Tab bar**: [its four places](tab-bar.md), on a phone.

Mode, theme and accent apply at once and never change other people's app. Priority colours (P1 to P4), warnings and errors, and the colours of your projects, labels and views keep their meaning in every theme. Every theme meets the same contrast rules in light and dark.
