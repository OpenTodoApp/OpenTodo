# Proposal

## Why

Settings → Capture says the browser extension is "in the repository", though it is in the Chrome Web Store and in Firefox Add-ons. Its **How to install** opens the guide, and the guide's way back leads to Help's own first page: the person who came from Settings is lost.

## What Changes

- **Browser extension** in Settings has a button to each store, beside How to install.
- **A guide's back link returns to the page it was opened from**: "Settings" to the Settings page left, "Back" to any other page. A guide chosen inside Help still goes back to Help.

No environment variable, no request by the app or the server (the stores open in a new tab when pressed), no dependency. Not **BREAKING**.

## Out of scope

- Keeping the origin across a reload: the guide then goes back to Help, as when opened by its address.
- Detecting the browser or whether the extension is installed.

ROADMAP: none; a correction to shipped features.

## Capabilities

### Modified Capabilities

- `share-capture`: the stores in Settings.
- `documentation`: the way back from a guide.
