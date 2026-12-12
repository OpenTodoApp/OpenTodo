# 03 Sync and data

The heart of OpenTodo. Everything else (REST, CalDAV, MCP, imports, rules) is a writer or a reader of this one model. The protocol in full: [docs/sync.md](../docs/sync.md). The tour of one edit: [docs/contributing/architecture-tour.md](../docs/contributing/architecture-tour.md).

## The model in one paragraph

Data changes only as **field-level operations** `{entity, entityId, field, value, ts, device}`. The server appends each accepted op to `ops`, labels it with a **sharing scope** in `op_scopes`, and keeps the winning value per field in `scope_fields` by **last-writer-wins** on `(ts, device)`. Replaying the same ops in any order gives the same state. Devices hold the same model in IndexedDB and apply the same winner rule, so they converge without a central lock.

## Sync exchange

```mermaid
sequenceDiagram
    autonumber
    participant UI as React view
    participant L as lib/ops.ts mutate()
    participant IDB as IndexedDB (Dexie)
    participant E as lib/sync.ts
    participant S as Server /api/v1/sync
    participant P as Other device

    UI->>L: rename task
    L->>L: op with HLC timestamp
    L->>IDB: one tx: update row + append to outbox
    IDB-->>UI: useLiveQuery re-renders at once
    E->>S: POST {ops: outbox, cursor}
    Note over E: offline: ops wait in the outbox
    S->>S: validate, scope, role check, LWW
    S-->>E: {accepted, rejected[], ops since cursor, new cursor, memberships}
    E->>IDB: drop acked ops, apply incoming ops (LWW)
    S-->>P: SSE event: cursor moved (no data)
    P->>S: POST {ops: [], cursor}
    S-->>P: the new op
    P->>P: apply, re-render
```

Key properties:

- **Offline first.** The UI never waits for the network; the outbox survives reloads.
- **Refused ops never block.** Each refused op comes back in `rejected` with a reason (`forbidden`, `scope_change`, `not_a_member`, `stale_ciphertext`, ...) and the server's value.
- **The event stream carries no data**, only "your cursor moved". At most 10 streams per account.
- **One clock per server.** Server-side writers take strictly increasing timestamps from `sync.Service.ServerTS`, devices use a hybrid logical clock (`web/src/lib/hlc.ts`).
- **Mergeable documents.** Rich-text notes are Yjs documents carried in op values and merged, not overwritten ([docs/sync.md § Mergeable documents](../docs/sync.md#mergeable-documents)).

## Sharing scopes

```mermaid
flowchart LR
    subgraph personal["user:#lt;id#gt; (personal scope)"]
        inbox["Inbox tasks"]
        privp["Unshared projects + tasks"]
        labels["Labels, saved views,<br/>prefs, reminders"]
    end
    subgraph shared["project:#lt;id#gt; (shared scope)"]
        sp["Shared project"]
        st["Its tasks, sections, fields,<br/>comments, attachments"]
    end
    members[("project_members<br/>REST only, never an op")]
    privp -- "first share: relabel in one tx" --> sp
    members -. "role check at receipt:<br/>viewer · editor · admin · owner" .-> shared
```

- A task never changes scope; moving across scopes is copy + tombstone.
- Workspaces are a directory (`workspace_id`), not a scope.
- A new member's devices back-fill the project's history before the normal pull.

## Synced entities

Declared once in `internal/sync/ops.go` `Schema`; the TypeScript types are generated from it (`web/src/generated/opSchema.ts`). The schema is additive: fields are never renamed or removed within 1.x.

```mermaid
erDiagram
    PROJECT ||--o{ TASK : contains
    PROJECT ||--o{ SECTION : "board columns"
    PROJECT ||--o{ FIELD : "custom fields"
    PROJECT ||--o| PROJECT_PREFS : "per user"
    PROJECT ||--o{ FORM : "desk forms"
    PROJECT ||--o{ PROJECT : "sub-projects"
    TASK ||--o{ TASK : subtasks
    TASK ||--o{ REMINDER : has
    TASK ||--o{ COMMENT : has
    TASK ||--o{ ATTACHMENT : has
    TASK ||--o{ TIME_ENTRY : tracks
    TASK ||--o{ HABIT_TALLY : "habit records"
    TASK }o--o{ LABEL : tagged
    TASK }o--o| PLACE : located
    NOTE }o--o{ TASK : "links, mentions"
    RULE }o--o{ TASK : automates
    ACCOUNT ||--|| USER_PREFS : settings
    ACCOUNT ||--o{ PROJECT : owns
    ACCOUNT ||--o{ LABEL : owns
    ACCOUNT ||--o{ NOTE : writes
    ACCOUNT ||--o{ RULE : "automation rules"
    ACCOUNT ||--o{ PLACE : "saved places"
    ACCOUNT ||--o{ VIEW : "saved views"
    ACCOUNT ||--o{ FRAME : "calendar frames"
    ACCOUNT ||--o{ SLOT : "calendar slots"
    ACCOUNT ||--o{ OBJECTIVE : "weekly / quarterly"
    ACCOUNT ||--o{ THEME : custom
    ACCOUNT ||--o{ REVIEW : "weekly review"
    ACCOUNT ||--o{ MEMORY : "assistant memory"
```

`ACCOUNT` is the user (a table, not an op entity). The 23 synced entities: `project`, `task`, `section`, `field`, `form`, `note`, `label`, `view`, `reminder`, `comment`, `attachment`, `time_entry`, `habit_tally`, `rule`, `frame`, `slot`, `theme`, `place`, `project_prefs`, `user_prefs`, `objective`, `memory`, `review`. Habits are tasks with `habit*` fields; recurring tasks are series (`series_id`, `occurrence_date`).

**Not synced** (ordinary tables, REST only): users, sessions, API tokens, app passwords, passkeys, project and workspace membership, invitations, owner settings, webhooks and deliveries, notification channels, calendar and issue connections, backups, audit events, push subscriptions, encryption key records.

## End-to-end encryption

Optional per account. Content fields are encrypted on the device at the single point where ops leave it; the server stores and relays ciphertext and can still resolve conflicts, because winners are chosen by `(ts, device)`, never by value.

```mermaid
flowchart LR
    pass["Passphrase"] -- "PBKDF2-SHA-256, 600k" --> pk["Passphrase key (AES-KW)"]
    rec["Recovery key<br/>56 base32 chars"] -- "HKDF-SHA-256" --> rk["Recovery KEK (AES-KW)"]
    ak["Account key<br/>AES-256-GCM, non-extractable"]
    pk -- wraps --> ak
    rk -- wraps --> ak
    ak -- "enc:v2: stamp + nonce + ciphertext<br/>AAD = entity, id, field, stamp" --> ops["Op values"]
    ak -- "1 MiB chunks" --> files["Attachments"]
    record[("Server: key record only<br/>encryption_keys")]
    pk -. "wrapped key" .-> record
    rk -. "wrapped key" .-> record
```

Integrations on an encrypted account: the `ot` CLI and the Obsidian plugin decrypt locally; a cloud MCP client works through the **relay** (`internal/relay`), which forwards the request to an unlocked device of the user. What is and is not hidden: [docs/e2ee.md](../docs/e2ee.md).

## Shared contracts

Logic that must answer the same on server and device lives twice, in Go and TypeScript, pinned by shared fixtures (`*.vectors.json`): recurrence, quick add (9 languages), zoned dates, filters, flows, sectors, kept subtasks, inbox, urgency, closed list, day parts, frames, free time, habits, note links, note search, reusable lists, origins, time tracking, activity, default reminders, rule matching, E2EE vectors. List and how to add one: [docs/contracts.md](../docs/contracts.md), [add-a-shared-contract](../docs/contributing/add-a-shared-contract.md).

Next: [04 Frontend](04-frontend.md).
