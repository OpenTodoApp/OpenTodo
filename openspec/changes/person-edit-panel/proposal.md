# Proposal

## Why

Editing a person opened a centred dialog that covered their page. pixari asked (2026-12-29) for the edits to a person to appear in the side panel instead, as a task's details do: the page stays in view, with what is open with them, while their details are changed.

## What Changes

- **Edit person opens in the side panel.** On a person's page, from 900 px, Edit and Add details open the form in the shell's side panel, beside the page. Below 900 px the form keeps filling the screen as before: there is no room for the page beside it, and a full-screen form already reads as a sheet. The form, its fields and its checks are the same; Save and Cancel sit at the panel's bottom edge, and Close or Escape close it without saving, as Cancel does.
- **New person stays a dialog.** Adding someone starts from the People list, with no page to keep beside it.

Not **BREAKING**: no op field, entity, setting, env var or dependency.

Out of scope: editing the details in place on the page, a New person panel, a warning before closing with unsaved changes (the dialog had none either).

Roadmap: none; a small evolution of People.

## Capabilities

### Modified Capabilities

- `people`: a new requirement "Editing a person beside their page".

## Impact

- Web: `web/src/app/people/PersonForm.tsx` (`openPersonEdit`, the form drawn in `PanelFrame`), `PersonPage.tsx`, `people.test.tsx`.
- Docs: `docs/people.md` if it names the dialog. Changelog fragment.
