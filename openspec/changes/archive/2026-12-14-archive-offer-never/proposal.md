# Proposal

## Why

Completing the last open task of a project offers to archive it. For a project that is often empty for a while, such as a shopping list or chores, the offer comes back every time and has to be dismissed (#2952).

## What Changes

- A project whose flow is Area (an ongoing list, `project-flow`) is never offered for archiving and never archived by the daily pass: it is never finished by definition.
- The offer gains "Don’t ask again": the project joins this device's skip list, the one an un-archived project already joins, so neither the offer nor the daily pass touches it again on this device.

One new string, translated in every shipped language. No new op field, route, setting or dependency.

Roadmap: none; GitHub issue #2952.

## Capabilities

### Modified Capabilities

- `trash-and-history`: projects never offered for archiving.

## Impact

- `web/src/lib/archive.ts`, `web/src/app/ArchivePrompt.tsx`, `web/src/lib/archive.test.ts`, the locale catalogs.
