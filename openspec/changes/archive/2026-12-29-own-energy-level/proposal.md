# Proposal

## Why

GitHub issue 4026: Deep, Medium and Low suit normal days, but on a sick day someone wants to see only the bare minimum, which is less than Low. Today they need a label and a saved view beside the energy they already use.

## What Changes

- **One more level, below Low.** A task's energy can also be `minimal`. It is stored, filtered, exported and carried by the API, the CLI, the agent tools, CalDAV, the vault and Obsidian like the other three.
- **Named by the person.** Settings → Features gains **One more level** under Energy levels while the switch is on. Once it has a name (such as "Plague"), the level is offered wherever Deep, Medium and Low are, under that name, and `~plague` or a start of it sets it in quick add. Without a name nothing changes for anyone.
- **Personal.** The name syncs to the person's devices, is encrypted for an account with end-to-end encryption and is never sent to other members, who read "Minimal" or their own name.

Not **BREAKING**: one additive preference field and one more accepted value. No environment variable, no migration, no route, no outbound request.

## Out of scope

- Renaming Deep, Medium and Low, or any number of levels (design D4).
- A "sick day" mode that hides everything else: a saved view of `energy: minimal` does it.
- The person's own name in the CLI's local parsing, the vault and Obsidian, which use `minimal`.

## Capabilities

### Modified Capabilities

- `task-energy`: a fourth value, and the level's own name
- `natural-language-capture`: `~minimal` and the own name
- `filter-queries`: `energy: minimal`
- `markdown-vault`: `[energy:: minimal]`
- `end-to-end-encryption`: the name is content

## Impact

- `internal/sync` (`energy` values, `user_prefs.energy_own`), `internal/quickadd`, `internal/filter`, `internal/ruleval`, `internal/agenttools`, `internal/vault`, `internal/caldav`, `internal/importer`, `internal/cli`
- `web/src/lib/energy.ts`, `lib/nlp`, the energy choices, Settings → Features, the Obsidian plugin
- `docs/method/set-up.md`, `quick-add.md`, `filters.md`, `api.md`, `mcp.md`, `cli.md`, `import.md`, `caldav.md`, `vault.md`, `e2ee.md`
