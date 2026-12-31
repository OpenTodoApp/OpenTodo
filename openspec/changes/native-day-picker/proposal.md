# Proposal

## Why

On the iPhone's quick sheet, Today, Tomorrow, Next week and No date take one tap, but any other day goes through Choose…, which closes the native sheet and opens the web date sheet over the list. Picking "next Thursday" is the slowest thing the sheet does, and the only one that leaves it. pixari asked for as many native parts as make sense (rented Mac day, 30 Dec 2026).

## What Changes

- With Native screens on, Choose… in the iPhone's quick sheet opens a month calendar in the sheet itself, the task's day marked and the week starting on the person's first day. A tap on a day sets it, through the same write as the picks, with its Undo.
- Under the calendar, More options opens the web date sheet as Choose… does today, for a time, a repeat or a deadline.
- The web app adds the calendar to the `task-sheet` view only for a shell that lists the `day-picker` capability; the day comes back as the existing `reschedule` intent. No task semantics in Swift.
- A shell without the capability, or a web app without the calendar: Choose… opens the web date sheet as before.

Out of scope: Android (follow-up), iPad (a task opens in the floating panel), times, repeats and reminders natively (the next change), any web screen. No op field, route, setting, environment variable or dependency.

Roadmap: none (an enhancement of the native screens).

## Capabilities

### Modified Capabilities

- `native-surfaces`

## Impact

Contract `mobile/contract/schema/channel.json` (`ShellDayPicker`, optional `dayPicker` on `ShellTaskSheet`) and `shell.json` (`day-picker`), under `x-since` 6, and the generated files; fixture `task-sheet-day-picker.json`; web `app/surfaces/taskSheetView.ts`, `app/surfaces/TaskSheetHost.tsx`; iOS `Surfaces/List/TaskSheet.swift`, `Bridge.swift`.
