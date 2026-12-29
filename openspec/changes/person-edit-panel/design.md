# Design

## D1. The existing panel slot

The form becomes a custom occupant of the shell's panel slot (`openPanel`, drawn in `PanelFrame`), the frame that project activity, history and the planning list use: a column beside the page from 900 px. No new pattern: `docs/design-patterns.md` already has the side panel for secondary content. pixari chose the side panel over the dialog in the thread; there was no workbench round because nothing new is drawn. The slot closes on its own when the route changes (another person, back to People), so a form never stays open for someone who is not on screen.

## D2. Buttons at the bottom edge

Save and Cancel stay where the dialog had them, sticky at the bottom of the panel's scrolling body, so a long form keeps them in reach.

## Interface budget

No chrome is added above a list, no task property, no sidebar destination, no shortcut. The panel is one scroll region, replacing the dialog's.

## D3. Phones keep the full-screen form

Below 900 px the panel frame is a sheet with a shell-level layer under the reminder banner, and the page beside it cannot show anyway; the dialog there is already a full-screen sheet. So the panel is used only where it docks (`SPLIT_QUERY`), and a narrower screen keeps the dialog.
