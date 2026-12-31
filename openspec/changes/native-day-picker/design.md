# Design

## D1. The calendar is part of the `task-sheet` view

`ShellTaskSheet.dayPicker` (`ShellDayPicker`): `day` (the task's day, YYYY-MM-DD, absent without one), `weekStart` (0 Sunday to 6 Saturday, from the person's date settings, as the web calendar uses), `task` (the `reschedule` intent for the task, without `date`), `more` (More options: the `sheet` `date` intent Choose… sends today) and `label` (the calendar's name, read out: "Choose a date"). Absent on a read-only or done task, as the picks are.

## D2. The shell fills in the day, nothing else

A tap on a day sends `dayPicker.task` with `date` set to that day. The web app applies it as every `reschedule`, the same write as the Today and Tomorrow picks, and answers with the toast and Undo. The calendar is SwiftUI's graphical `DatePicker` with the person's calendar and `weekStart` as its first weekday; Swift decides no date: no "next week", no limits.

## D3. Choose… opens it in the sheet

With `dayPicker`, Choose… shows the calendar under the picks instead of closing the sheet; a second tap hides it. More options closes the sheet and sends `more`, so the web date sheet opens as before. A still picture (the snapshot tests) shows the calendar open.

## D4. Capability and contract

`day-picker` is listed by the iPhone shell with the frame and the native lists. Everything new is optional or a new name under `x-since` 6, which is not released yet, so the contract `VERSION` stays 6. A web app without the field: Choose… behaves as before.
