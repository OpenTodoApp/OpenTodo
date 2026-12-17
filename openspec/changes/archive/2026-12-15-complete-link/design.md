# Design

## D1. The address

`/task/<id>?complete` (any value, or none) is read with the shell actions (`lib/shellActions.ts` `shellUrlAction`, with the path), so it is removed from the address the same way and at the same moment. It is a task's own link plus one word, so the person builds it from **Copy link**. The widget's `/?complete=<id>` keeps its meaning and stays background-only; a background run reads no path and never sees this one.

## D2. Ask, then complete

The visible app waits for the first sync (as a notification's Done does), so a task created on another device is there, then shows a dialog over the task's page: the title, Cancel and Complete. Complete runs the row's completion (`completeWithUndo`: occurrence, habit tip, Undo toast). The dialog loads lazily with the first link. Rejected: completing at once (any page or app could open the address and tick a task without the person knowing) and a server route (it would act without the local-first path and need a token in the link).

## Security

The link carries no secret and needs the app's own session: signed out, the app shows sign-in and nothing is asked. A viewer of a shared project gets the read-only reason, not a Complete button.

## Data model

None. The completion is the ordinary completion ops, offline first.

## Interface budget

A dialog on request only; no new row, menu item or shortcut.
