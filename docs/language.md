---
title: The app in your language
summary: "Pick the language of the app once and every device follows: eleven languages plus nine community translations, with dates and notifications to match."
audience: user
section: Guides
specs: [localization]
screens: [settings/language]
order: 143
---
# The app in your language

<picture><source srcset="images/settings-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/settings-light.webp" alt="The Settings page with its You and App groups; the first section of the App group holds the language, the start view and the date and time options."></picture>

OpenTodo speaks **English**, **Deutsch**, **Français**, **Español**, **Italiano**, **Português**, **简体中文**, **Nederlands**, **Türkçe**, **Polski** and **Català**, and as community translations **Русский**, **日本語**, **العربية**, **Čeština**, **Svenska**, **繁體中文（台灣）**, **Dansk**, **Українська** and **한국어**. Pick one in **Settings → Account → Language and region → Language**; each is listed in its own language, so you can find yours whatever the app shows now. A browser set to Simplified Chinese (`zh`, `zh-CN`, `zh-Hans`, `zh-SG`) is offered 简体中文. A browser set to Traditional Chinese (`zh-TW`, `zh-HK`, `zh-MO`, `zh-Hant`) is offered 繁體中文（台灣）; an explicit Hans tag keeps 简体中文 even in Taiwan, Hong Kong or Macau. Simplified Chinese hasn't been reviewed by a native speaker yet; if you speak it, [help on the translation review discussion](https://github.com/OpenTodoApp/OpenTodo/discussions/906). Arabic is a machine draft that no native speaker has read yet; if you speak it, [become its reviewer](translating.md#maintainers). Japanese is a machine draft waiting for a native speaker's review; if you read Japanese, [help on issue #884](https://github.com/OpenTodoApp/OpenTodo/issues/884). Quick add reads Russian and Swedish dates, repeats and reminders, and Chinese dates and repeats. It does not read Japanese or Arabic dates yet: write them in English (`tomorrow 3pm`). In Arabic the whole app is laid out right to left, with Western digits.

- **System** uses the first language of your browser that the app has, and English otherwise. The option names the language it picked, for example *System (Deutsch)*.
- Your choice belongs to your account: every device you sign in on switches to it after the next sync, also when you changed it offline.
- The app switches at once, without a reload.
- A **community translation** is listed after the others. Once you pick one, the setting says so; text it does not have yet is in English. Email availability depends on the respective language's email catalog.

Typed Quick add also reads Danish dates, times, repeats, reminders and deadlines. To select Danish manually with any interface language, open **Settings → Capture → Quick add**, uncheck **Follow browser languages** and select **Dansk**.

## What changes

- Every menu, button, message and notice of the app.
- **Dates and times**: month and weekday names, and on **System** the order of day and month and the clock, follow the language. Your browser's region is kept when it is the same language, so Swiss German stays Swiss German. Your own [date and time formats](settings-app.md#date-and-time) still win.
- **Quick add and voice** try the language you picked first, then your browser's languages, unless you chose their languages yourself in [Capture](settings-app.md#capture). See [Quick add syntax](quick-add.md#languages).
- **Reminder notifications** on your phone or computer, including **Snooze 10 min** and **Dismiss**. See [Notifications](notifications.md#language).
- **Messages from the server**, such as a wrong password, are shown in your language.

## What stays the same

- Your tasks, projects, labels and comments are never translated.
- Filter queries and repeat rules keep their English keywords (`due <= tomorrow`, `every weekday`), so a saved view works in every language.
- The guide in **Help** and this documentation are in English; Help says so in your language.
- The browser extension follows your browser's language. See [Capturing pages](capture.md#browser-extension).

## Offline

The app downloads only the languages this device has shown. A language is loaded the first time it appears and is then kept on the device, updates included, so switching back to it works offline. A language never used on this device needs a connection the first time. Without one, the app stays in its current language, the setting says so, and your choice applies as soon as it can.
