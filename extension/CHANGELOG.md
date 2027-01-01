# OpenTodo Capture changelog

The browser extension versions on its own, independently of the app. `make extension` refuses a build whose manifest version is not the first entry here.

## 0.8.3 - 2026-12-30

- The new Outlook on the web (`outlook.cloud.microsoft`) is recognised: the subject becomes the line, "From:" starts the description and the message link becomes the Outlook chip. Its tab keeps the list's title, so the subject is read from the reading pane on your click; the message body is never read.
- **Clip to note in OpenTodo** on an open message does the same: the subject is the note's title and "From:" leads the quote.

## 0.8.2 - 2026-12-30

- The default mode is now called **Review in OpenTodo** (it was "Capture screen", which sounded like taking a screenshot). It works as before: Save opens your server, where you check the task and save it. The popup's fallback button has the same name.

## 0.8.1 - 2026-12-28

- Settings page: "Check and save token" with an empty token field says "Paste a token first." instead of doing nothing, and saving the server address clears an earlier "Save the server address first."

## 0.8.0 - 2026-12-26

- Firefox: **OpenTodo in the sidebar**. Open it from the sidebar's extension list (or View → Sidebar) and the app on your server stays beside the page you are reading; it is narrow enough for any sidebar width. Until a server is set, the sidebar asks for it (GitHub issue #3346).

## 0.7.0 - 2026-12-12

- **Clip to note in OpenTodo** in the context menu of a page or a selection: the capture screen opens on Note, with the selected text as a quote and a link to the page. A later clip from the same page can join the same note.

## 0.6.5 - 2026-12-04

- Firefox: saving the token on the settings page asks for access to the server's address straight from the click, so Quick save works once access is granted (it said access was not granted, GitHub issue #2463).

## 0.6.4 - 2026-11-06

- The settings page's Save button has enough contrast in light and dark (WCAG 2.2 1.4.3), like the popup's.

## 0.6.3 - 2026-11-05

- The new tray mark as the toolbar and store icon, the same as the app's.

## 0.6.2 - 2026-10-31

- A shorter description in every language, within the Chrome Web Store's 132-character limit.

## 0.6.1 - 2026-10-22

- The new OpenTodo mark as the toolbar and store icon, the same as the app's.

## 0.6.0 - 2026-10-22

- A popup instead of a new window: the toolbar button and Alt+Shift+O open a quick-add line prefilled from the page, a project and a label picker, the page as the task's origin, and Save.
- Two modes on the options page. **Capture screen** (the default) opens your server's capture screen as before; the extension holds no token and sends nothing itself. **Quick save** creates the task at once with an API token, previewing dates, projects, labels, priority and reminders as chips in your account's language.
- "Add to OpenTodo" on links and images too: a link's text becomes the line and its address the origin; an image's address starts the description, and the extension never downloads the image.
- Messages open in Gmail or Outlook on the web: the subject becomes the line, the message link the origin (shown as Gmail or Outlook in the app), and the sender the first line of the description. The message body is never read.
- Two packages, one for the Chrome Web Store and one for addons.mozilla.org, built from one source manifest.

## 0.5.0

- The capture screen of your own server for the current page, its selection or a screenshot, from the toolbar, the shortcut or the context menu.
