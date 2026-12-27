## Why

An MCP assistant can create “Book hotel” under “Plan trip” but cannot put an existing booking task there. Recreating it loses the original task ID and splits its history (#3467).

## What Changes

Allow `update_tasks` to set, replace or clear a parent. Keep project moves, section changes and the REST agent token field list out of scope.

## Capabilities

### Modified Capabilities

- `mcp-server` gains parent edits for existing tasks.

## Impact

Extends the shipped `agent-tools-complete` work in ROADMAP.md through the existing task write planner and MCP schema.
