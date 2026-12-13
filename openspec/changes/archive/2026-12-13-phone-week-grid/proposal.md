# Week as a time grid on a phone

## Why

Below 640 px the Week is an agenda grouped by day, without a time axis. The Day already has a time grid on a phone, but people who plan visually want several days side by side on the grid, a few at a time, and swipe through them (GitHub issue #2724).

## What Changes

- The Week's menu on a phone offers **Time grid**. While it is on, the Week shows three days from the anchor day as the same time grid as Day and Week. The chevrons, the range keys and a horizontal swipe move three days.
- The choice is a device preference in the existing `calendar.grid` meta row (`phoneWeekGrid`), off by default. It is never synced and needs no op field.
- From 640 px nothing changes. With the choice off, the phone keeps its agenda.

Not **BREAKING**.

ROADMAP: not on the roadmap; GitHub issue #2724.

## Capabilities

### Modified Capabilities

- `time-blocking`: MODIFIED "Planning list and phone agenda" (the phone's Week may be a three-day time grid).
