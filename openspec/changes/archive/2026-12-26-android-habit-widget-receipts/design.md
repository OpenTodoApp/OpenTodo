# Design

## Context

The launcher shows the tap immediately. The web engine owns all habit data and may finish the action before its background observer has loaded. A worker can also receive an overlapping publication.

## Goals / Non-Goals

Confirm one specific dated change across local save, widget refresh and later sync. Keep the existing widget layout and the app's habit rules.

## Decisions

1. Confirm an already satisfied action or a successful write through the app's existing habit functions. Preserve the requested day when a series has moved or its due date is stale.
2. Match the receipt's id, logical day, action and amount to the private work item. A receipt can predate the observer. Persist a connected sync separately when the op log has pending writes.
3. Guard against stale publications. A lock or account reset takes precedence over any pending read.

There are no new fields, tables, dependencies, network destinations or screen changes. Image size and memory use are essentially unchanged.

## Risks / Trade-offs

An unavailable or incompatible habit may leave work unconfirmed. Bound retries on a reachable server and keep a saved tap out of later sync attempts so a correction on another device survives.
