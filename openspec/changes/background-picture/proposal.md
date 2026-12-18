# Proposal

## Why

People want the app to feel like theirs. Mode, accent and themes change colour but not mood; a quiet picture of their own behind the sidebar and the page, kept faint enough that text stays readable, is a common wish for a daily-use app.

## What Changes

- Settings → Appearance gets one row, **Background picture**: choose a picture file from the device, then pick **Off**, **Whole screen** (one picture behind the sidebar and the page together) or **Sidebar and page** (the picture in the sidebar and in the page, each filled on its own), and an **Opacity** from 5 to 50 percent.
- The picture is scaled down in the browser (longest side 1600 px, JPEG) and kept in device storage. It is per device, never synced, never uploaded, and no request is made for it. No op, no route, no schema change.
- The picture is laid under a veil of the pane's own colour, so the opacity follows the theme in light and dark.
- From 768 px up. Below that, the phone layout is unchanged.

## Out of Scope

- Pictures from the internet or a built-in gallery (a third-party request, or assets to ship and license).
- Syncing the picture between devices.
- A picture behind the task detail panel, dialogs or the phone layout.
- Blur, position or fit options.
