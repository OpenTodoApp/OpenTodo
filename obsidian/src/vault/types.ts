// The engine's boundary (obsidian-vault-sync task 3.1): a file adapter, a
// transport and a crypter, so the engine imports nothing from Obsidian and
// runs the shared vectors against in-memory stand-ins.
import type { Op } from './store'

/**
 * The vault folder. Paths are slash-separated and relative to it; `list`
 * returns every file below it, hidden ones and those in hidden folders too
 * (`.opentodo/state.json`, iCloud's `.<name>.icloud`).
 */
export interface FileAdapter {
  list(): Promise<string[]>
  read(path: string): Promise<string | null>
  /**
   * Writes a file, creating its folders. With expected, only while the file
   * still holds that text (null: while it does not exist): an edit made since
   * the sync read the file is kept, and the next sync merges it.
   */
  write(path: string, text: string, expected?: string | null): Promise<unknown>
  /** Writes path.tmp, then renames it over path (the state file). */
  writeAtomic(path: string, text: string): Promise<void>
  remove(path: string): Promise<void>
  /** Removes a folder when it is empty. */
  removeDir(path: string): Promise<void>
  exists(path: string): Promise<boolean>
}

/** One POST /api/v1/sync exchange (docs/sync.md "Exchange"). */
export interface Request {
  device: string
  cursor: number
  ops: Op[]
  features?: string[]
  backfillAck?: number
}

export interface Reply {
  ops: Op[]
  cursor: number
  hasMore?: boolean
  serverTime?: number
  generation?: string
  rejected?: { id: string; reason: string; serverTime?: number }[]
  memberships?: { projectId: string }[]
  purged?: { entity: string; entityId: string }[]
  backfillSeq?: number
}

export interface Transport {
  exchange(req: Request): Promise<Reply>
}

/** Opens and seals content values of an encrypted account on the device. */
export interface Crypter {
  open(entity: string, id: string, field: string, value: string): Promise<string>
  /** Seals for the op with timestamp ts: a v2 envelope is bound to it (e2ee-rollback D3). */
  seal(entity: string, id: string, field: string, plaintext: string, ts: number): Promise<string>
}

/** The installation that syncs a folder (state.go Owner). */
export interface Owner {
  kind: 'cli' | 'obsidian'
  install: string
  label: string
}

export interface Options {
  files: FileAdapter
  transport: Transport
  crypter?: Crypter | null
  userID: string
  now: () => number
  /** The machine's time zone, an IANA name. */
  zone: string
  readOnly?: boolean
  dryRun?: boolean
  /** A new state (ot vault init); else the folder's state file is read. */
  state?: State | null
  owner?: Owner | null
  takeOver?: boolean
  /** The device id of a new or taken-over vault (tests pin it). */
  newDevice?: () => string
  /** Plaintext of ciphertext values opened by earlier syncs, keyed by entity, id, field and value; kept by the caller so a sync opens only new values. */
  plain?: Map<string, string | null>
  /** Lets a whole-vault sync trash more than MAX_TRASH tasks. */
  allowTrash?: boolean
}

export interface Event {
  kind: string
  file?: string
  task?: string
  text: string
}

/** What a sync did (internal/vault Report). */
export interface Report {
  written: number
  created: number
  updated: number
  trashed: number
  conflicts: number
  warnings: string[]
  cursor: number
  events: Event[]
  projects: number
  tasks: number
  planned?: Op[]
  files?: string[]
}

export interface FileState {
  project: string
  hash: string
  /** When the file was first held as half saved (unix ms; engine.ts halfSaved), while it stays empty or cut short. */
  held?: number
  /** The length in UTF-8 bytes of what was written (state.go FileState.Size). */
  size?: number
  /** prefixHash of each prefix of what was written that ends at a line end, in order; none past MAX_PREFIXES lines. */
  prefixes?: string[]
}

/** The vault's state file, .opentodo/state.json (version 2, state.go). */
export interface State {
  version: number
  device: string
  profile: string
  server: string
  cursor: number
  generation?: string
  clock: number
  offset: number
  backfill_ack?: number
  shared?: string[]
  store: import('./store').Store
  /** Rows a half-saved file held was printed from (state.go State.Held): its next read merges against them. */
  held?: import('./store').Store
  files: Record<string, FileState>
  printed: Record<string, string>
  extra?: Record<string, string>
  initialized: boolean
  /** A linked TaskNotes folder: the plugin refuses such a folder and keeps the member. */
  tasknotes?: unknown
  owner?: Owner
  lease_until?: number
  /** Standalone notes in Notes/ (vault-notes): written by `ot vault`; the plugin keeps the members and leaves Notes/ alone. */
  notes?: boolean
  notes_seeded?: boolean
  note_files?: Record<string, { path: string; hash: string }>
  viewing?: string[]
  /** A whole Obsidian vault (state.go State.Whole): folders are projects, lines stay in their notes. */
  whole?: boolean
  /** A vault folder → its project, in a whole vault. */
  folders?: Record<string, string>
  /** Folders and files a whole vault never reads. */
  exclude?: string[]
  /** Tasks a whole vault trashed because their line was gone: a line that comes back restores them. */
  gone?: Record<string, boolean>
}

/** A whole-vault sync that would trash n tasks whose lines are gone and take out the lines of tasks trashed in the app, more than MAX_TRASH together (whole.go TrashError); nothing was changed. */
export class TrashError extends Error {
  constructor(public n: number, public lines = 0) {
    super(lines === 0 ? `the sync would trash ${n} tasks whose lines are gone; nothing was changed`
      : n === 0 ? `the sync would take out ${lines} lines of tasks trashed in the app; nothing was changed`
        : `the sync would trash ${n} tasks whose lines are gone and take out ${lines} lines of tasks trashed in the app; nothing was changed`)
  }
}

/** A sync stopped by a vault limit; nothing was written or pushed. */
export class LimitError extends Error {}

/** A folder another installation owns (vault_owned); nothing was sent. */
export class OwnedError extends Error {
  constructor(message: string, public owner: Owner, public leaseUntil: number, public running: boolean) {
    super(message)
  }
}

/** The folder has no state file. */
export class NotVaultError extends Error {}

/** A state written by a newer engine. */
export class NewerStateError extends Error {}

/** A state with a TaskNotes folder linked: the plugin leaves it to ot vault. */
export class TaskNotesError extends Error {}
