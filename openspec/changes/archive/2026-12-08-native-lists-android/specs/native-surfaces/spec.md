# Spec Delta

## Purpose

Defines native surfaces: screens and watch views that the Android and iOS apps draw natively from views the web app computes. It covers the guarantees every such surface keeps: one engine, intents only, a web fallback, the account's theme and accessibility, encrypted accounts, device checks and promotion to default.

## ADDED Requirements

### Requirement: Native lists on Android
With Native screens on, Inbox, Upcoming, a project in its List layout and a label in the Android app SHALL be native surfaces that show what the phone lists show, in the same order and with the same words: the groups and sections with their headings and counts, the rows with their details, the empty state, Upcoming's week of days under its title, each Upcoming day's events, a project's colour, sections, folds and completed tasks, and a label's colour. Rows SHALL behave as in the native Today: complete with a tap on the circle or a swipe right, schedule with a swipe left, the row's actions on a hold (Move to project among them), the task's page on a tap, and Undo; reordering these lists stays in the web list. Folding a section SHALL be stored where the web list stores it. Every change SHALL be an intent the web app applies through its own operations, offline included. Lists in other layouts and the other lists stay web pages inside the native frame.

#### Scenario: Complete in the Inbox
- **WHEN** the person swipes a task to the right in the native Inbox
- **THEN** the row leaves, a message offers Undo, and the laptop shows the task completed after the next sync

#### Scenario: Upcoming's week
- **WHEN** Upcoming lists five tasks tomorrow and one on the third day, and the person taps the third day's pill
- **THEN** tomorrow's pill shows three dots, the third day's one, the other days none and cannot be chosen, and the list scrolls to the third day

#### Scenario: A folded section
- **WHEN** the person folds the section "Later" of a project in the native list
- **THEN** its rows hide at once, the heading keeps its count, and the section is still folded the next time the project opens on this phone, natively or in the web list

#### Scenario: Move to a project
- **WHEN** the person holds a row in the native Inbox and chooses Move to project, then picks "Home"
- **THEN** the project picker of the web app opens over the list, the task moves to Home with Undo, and the row leaves the Inbox

#### Scenario: A board
- **WHEN** a project is shown as a board
- **THEN** its web board shows inside the native frame, and switching it back to List shows the native list

### Requirement: Moving between native lists is instant
Moving between native lists by the tab bar or the drawer SHALL draw the list's last content at once when the app has shown it before in this run, and replace it with the live content without a jump. A cold start SHALL draw the last native list left, under the rules of "Today opens at once": kept under the widget rules, drawn only for the same server and app build, never for an encrypted account, and Today only on the day it was kept.

#### Scenario: Back to the Inbox
- **WHEN** the person goes from the native Inbox to Today and back to the Inbox
- **THEN** the Inbox's rows show in the first frame, and a task added meanwhile on the laptop appears once the live list arrives

#### Scenario: Cold start on a project
- **WHEN** the person leaves the app on the native list of the project "Home", with "Last used" as the start view, and opens it again
- **THEN** the project's rows are the first thing drawn
