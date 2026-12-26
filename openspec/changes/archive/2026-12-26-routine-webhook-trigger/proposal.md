# Proposal

## Why

Habits often track something already recorded elsewhere: a step goal in a health app, a workout in a training log, a payment in a finance tool (#3540). A routine can already log a habit (`routines` "Habit steps"), but nothing outside OpenTodo can start one without a full API token and a client-made run id, so bridging that data means writing a script that holds a token able to do anything. Phone shortcuts, Home Assistant, n8n and most self-hosted tools can call an address; they should be able to start one routine and nothing else.

## What Changes

- A new trigger, **When an app calls its address** (`webhook`). Its routine runs only when its secret address is called with a POST, as the person who made the address; the trigger's output is the day it was called, so "Log a habit" and every other step work as on a schedule.
- Each such routine can have one address, `POST /api/v1/hooks/{secret}`. The secret is shown once; the server keeps only its hash. The routine editor makes, replaces and removes it in the trigger's details.
- Three signed-in routes manage it: `GET`, `POST` and `DELETE /api/v1/rules/{id}/hook`.
- Runs it starts have the source `webhook` in the routine's history.

Out of scope: reading the caller's body or query into steps (an amount, a note), signatures on incoming calls (the secret in the address is the credential, as for the task feed and public links), GET calls, more than one address per routine, a webhook trigger for rules without steps. No new environment variable, no dependency, no change to the op log format.

Roadmap: none (an enhancement of routines and habits asked for in #3540; within the scope rule of enhancements, bugs and multi-device).

## Capabilities

### Modified Capabilities

- `automation-rules`
- `routines`
- `audit-log`

## Impact

`internal/ruleval` (trigger kind), `internal/rules` (runs and the address store), `internal/store/migrations` (one server-only table), `internal/httpapi` (four routes, one public), `internal/audit`, the agent tools' and assistant's trigger descriptions, `web/src/lib/types.ts`, `web/src/lib/rules`, the routine editor's When card and run history, `docs/routines.md`.
