@AGENTS.md

OpenSpec workflow for Claude Code: `/opsx:propose "<idea>"` plans a change, `/opsx:apply` implements it, `/opsx:archive` merges its specs into `openspec/specs/`. Project constraints for artifacts live in `openspec/config.yaml`.

UI work: the `ui` skill (`.claude/skills/ui`) and the `ui-reviewer` agent.

GitHub issues: the `report-bug` and `suggest-feature` skills (`.claude/skills/`).
