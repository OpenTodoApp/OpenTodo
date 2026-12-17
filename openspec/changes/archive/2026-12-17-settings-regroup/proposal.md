# Proposal

## Why

User feedback on r/OpenTodoApp: "Restructure settings menu/structure and where things are located". An owner sees 15 sections in five groups. General is a drawer of unrelated pages (start view, keyboard, focus timer, priorities, tasks, notes, maps), a feature's settings sit far from its switch in Features, and the server's sections (People, Server) sit among the person's own.

## What Changes

The maintainer chose **A** from the workbench proposal (`Proposals/settings-regroup`), built with the smaller steps in design D3:

- **A: Fewer sections.** Nine sections in three groups (You; How you work; Together and connected), then the server's settings in one entry, "Server administration", set apart at the end for the owner. General becomes **Tasks** (start view and briefing, priorities, completing tasks, keyboard). Focus timer, Notes and Maps move under **Features**, beside their switches. Language and region becomes a page of Account. About moves to the footer line. AI and Integrations become one section.
- **B: Short list, then More.** A's sections, with the six most used first (Account, Appearance, Tasks, Features, Notifications, Data) and Capture, Workspaces and AI and integrations behind "More settings", then "Server administration".

Either way every setting keeps its page, its search entry and its help link; old addresses (`/settings/general/focus` and the rest) redirect to the new ones (settings-navigation "Legacy settings addresses").

## Capabilities

### Modified Capabilities

- `settings-navigation`: "Settings overview", "Settings groups", "Account and General section contents", "Legacy settings addresses", "Settings sub-pages", "Features page", "Settings search".

## Impact

- `web/src/app/settingsSections.ts` (groups, sections and pages), the legacy address table, the settings search index, the help screens' section names, the Settings stories and baselines, `docs/settings*.md`.
- No new op, route outside `/settings`, setting or dependency.
