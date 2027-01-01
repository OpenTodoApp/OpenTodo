// One sync of a vault folder: the TypeScript twin of internal/vault (engine.go,
// exchange.go, plan.go), pinned to it by internal/vault/testdata/sync
// (OpenSpec change obsidian-vault-sync, design D1, D2). It reads and writes
// through a FileAdapter, exchanges through a Transport and never imports
// Obsidian. TaskNotes is not ported: a folder with one linked is refused.
import { isContentField } from '../../../web/src/lib/e2eeEnvelope'
import type { Entity } from '../../../web/src/lib/types'
import { nameId } from '../../../web/src/lib/ids'
import { isTaskLine, type Doc } from './doc'
import { goJSON, hashOf, opID, own, prefixHash, short, sortedKeys, utf8 } from './gojson'
import { merge } from './merge'
import { plan } from './plan'
import { checkOwner, loadState, LEASE_MS, randomDevice, saveState, STATE_DIR, takeOver } from './state'
import * as S from './store'
import { changedInApp, excluded, loadWholeConfig, mergeWhole, planWhole, trashBrake, type WholeConfig } from './whole'
import { LimitError, TaskNotesError, type Event, type FileState, type Options, type Reply, type Report, type Request, type State } from './types'
import { isCiphertext, View } from './view'
import { localDateTime } from './zone'

/** How long an empty file stays held as half saved (engine.go halfSavedHold). */
const HALF_SAVED_HOLD = 5 * 60_000

/**
 * Whether text looks like the file fs was written as, cut short by a save in
 * progress (engine.go cutShort): shorter than what was written, and everything
 * up to its last line end a prefix of it that ends at a line end. With no
 * prefixes kept, a shorter file without its last line end counts as cut short.
 */
function cutShort(text: string, fs: FileState): boolean {
  const size = utf8(text).length
  if (!fs.size || size === 0 || size >= fs.size) return false
  if (!fs.prefixes || fs.prefixes.length === 0) return !text.endsWith('\n')
  const k = text.lastIndexOf('\n') + 1
  if (k === 0) return true
  return fs.prefixes.includes(prefixHash(text.slice(0, k)))
}

export const MAX_FILE_BYTES = 1 << 20
export const MAX_FILE_LINES = 5000
export const MAX_TASKS = 20000
export const MAX_NOTE_BYTES = 64 << 10

/** The protocol additions the vault handles. */
const FEATURES = ['clock_skew', 'backfill_ack', 'invalid_ops']

/** A pending value of a field: what the Go engine keeps in its map[string]any bodies. */
export type Body = Map<string, unknown>

export class Engine {
  st: State
  rep: Report = { written: 0, created: 0, updated: 0, trashed: 0, conflicts: 0, warnings: [], cursor: 0, events: [], projects: 0, tasks: 0 }
  base: S.Store
  app: S.Store
  startCursor: number
  reseed: S.Op[] = []
  refused = new Set<string>()
  stamped = new Map<string, number>()
  disk = new Map<string, string>()
  changed = new Set<string>()
  parsed = new Map<string, Doc>()
  fileOf = new Map<string, string>()
  skip = new Set<string>()
  bodies = new Map<string, Map<string, Body>>()
  order: string[] = []
  fresh = new Set<string>()
  conf = new Map<string, string[]>()
  ops: S.Op[] = []
  retouch = new Set<string>()
  takeOver = false
  pending = new Set<string>()
  /** The half-saved files among pending, with their first hold time. */
  held = new Map<string, number>()
  /** Plaintext of ciphertext values: entity\0id\0field\0value → text, null when it does not open. */
  plain: Map<string, string | null>
  /** Ids given to new lines, by file and by the line's text and occurrence (engine.go freshLines). */
  freshLines = new Map<string, Map<string, string>>()
  /** Tasks a whole vault found by the [opentodo:: <link>] of a line sent with Send line (engine.go sent). */
  sent = new Set<string>()
  /** A whole vault's reading of Obsidian's settings, and the note each line was found in this run (whole.ts). */
  whole: WholeConfig | null = null
  wholePlaced: Map<string, string> | null = null
  /** A whole vault's notes on disk that are not read, and the tasks changed in the app since the last sync (engine.go kept, appChanged). */
  kept = new Set<string>()
  appChanged = new Set<string>()
  /** Notes saved while the sync wrote them: their base is held like a half-saved file's (engine.go raced). */
  raced = new Set<string>()

  constructor(public o: Options, st: State) {
    this.st = st
    // Files held half saved last sync merge against what they were printed
    // from; the app's newer values stay in the store (engine.go Sync).
    this.base = st.store
    if (st.held && Object.keys(st.held).length > 0) {
      this.base = S.clone(st.store)
      for (const [entity, rows] of Object.entries(st.held)) {
        this.base[entity] ??= {}
        for (const [id, row] of Object.entries(rows)) this.base[entity][id] = row
      }
    }
    delete st.held
    this.app = S.clone(st.store)
    this.startCursor = st.cursor
    this.plain = o.plain ?? new Map<string, string | null>()
  }

  event(kind: string, file: string, task: string, text: string): void {
    const ev: Event = { kind, text: '' }
    if (file) ev.file = file
    if (task) ev.task = task
    ev.text = text
    this.rep.events.push(ev)
  }

  warn(text: string): void {
    this.rep.warnings.push(text)
  }

  nowMS(): number {
    return this.o.now()
  }

  sharedSet(): Set<string> {
    return new Set(this.st.shared ?? [])
  }

  view(s: S.Store): View {
    return new View(s, this.o.crypter ? (e, id, f, v) => this.plain.get(`${e}\0${id}\0${f}\0${v}`) ?? null : null, this.o.zone, this.sharedSet())
  }

  /** A task's sharing scope: its project when shared, else private. */
  scopeOf(project: string): string {
    return (this.st.shared ?? []).includes(project) ? project : ''
  }

  /** The id of an entity the vault creates, derived from what made it (design D6). */
  newID(kind: string, ...parts: string[]): string {
    return nameId('vault-' + kind, `${this.st.device}\x00${this.startCursor}\x00${parts.join('\x00')}`)
  }

  /** The pending field values of an entity, creating it. */
  body(entity: string, id: string): Body {
    let byID = this.bodies.get(entity)
    if (!byID) this.bodies.set(entity, (byID = new Map<string, Body>()))
    let b = byID.get(id)
    if (!b) {
      byID.set(id, (b = new Map<string, unknown>()))
      this.order.push(`${entity}:${id}`)
    }
    return b
  }

  peek(entity: string, id: string): Body | undefined {
    return this.bodies.get(entity)?.get(id)
  }

  /** Appends a file line to the file's conflict file (D7). */
  conflict(p: string, raw: string, what: string): void {
    // A whole vault adds no note: its conflicts are kept beside its state (merge.go conflict).
    const cp = this.st.whole ? `${STATE_DIR}/conflicts/${p}` : p.replace(/\.md$/, '') + '.conflict.md'
    const when = localDateTime(this.nowMS(), this.o.zone)
    const lines = this.conf.get(cp) ?? []
    lines.push(`## ${what}, ${when}`, '', raw.replace(/^[ \t]+/, ''), '')
    this.conf.set(cp, lines)
    this.rep.conflicts++
    this.event('conflict', cp, '', `conflict in ${p} (${what}); the file's line is in ${cp}`)
  }

  // ---- clock (exchange.go) ----

  next(): number {
    let t = this.nowMS() + this.st.offset
    if (t <= this.st.clock) t = this.st.clock + 1
    this.st.clock = t
    return t
  }

  receive(ts: number): void {
    if (ts > this.st.clock) this.st.clock = ts
  }

  observe(serverTime: number | undefined): void {
    if (!serverTime || serverTime <= 0) return
    const skew = serverTime - this.nowMS()
    this.st.offset = skew > 2000 || skew < -2000 ? skew : 0
    if (this.st.clock > serverTime + 5 * 60 * 1000) this.st.clock = serverTime
  }

  // ---- decryption ----

  /** Opens every ciphertext value of a store the run has not opened yet. */
  async openAll(s: S.Store): Promise<void> {
    const c = this.o.crypter
    if (!c) return
    for (const entity of Object.keys(s)) {
      for (const id of Object.keys(s[entity])) {
        const row = s[entity][id]
        for (const field of Object.keys(row)) {
          const v = row[field].v
          if (typeof v !== 'string' || !isCiphertext(v)) continue
          const key = `${entity}\0${id}\0${field}\0${v}`
          if (this.plain.has(key)) continue
          try {
            this.plain.set(key, await c.open(entity, id, field, v))
          } catch {
            this.plain.set(key, null)
          }
        }
      }
    }
  }

  // ---- exchange (exchange.go) ----

  request(ops: S.Op[]): Request {
    const req: Request = { device: this.st.device, cursor: this.st.cursor, ops, features: FEATURES }
    if (this.st.backfill_ack) req.backfillAck = this.st.backfill_ack
    return req
  }

  async pull(): Promise<void> {
    for (;;) {
      const rep = await this.o.transport.exchange(this.request([]))
      if (this.generation(rep)) continue
      this.absorb(rep)
      if (!rep.hasMore) return
    }
  }

  /** After a restore the vault pulls again from zero and re-sends what it knew (docs/sync.md "Log generation"). */
  generation(rep: Reply): boolean {
    const gen = rep.generation ?? ''
    const mine = this.st.generation ?? ''
    if (gen === '' || mine === '' || gen === mine) {
      if (mine === '') this.st.generation = gen
      return false
    }
    this.st.generation = gen
    this.st.cursor = 0
    this.st.backfill_ack = 0
    for (const entity of sortedKeys(this.base)) {
      const byID = this.base[entity]
      for (const id of sortedKeys(byID)) {
        const row = byID[id]
        for (const field of sortedKeys(row)) {
          const f = row[field]
          this.reseed.push({ id: opID(this.st.device, entity, id, field, 'reseed:' + gen, goJSON(f.v)), entity, entityId: id, field, value: f.v, ts: f.t, device: f.d })
        }
      }
    }
    this.app = {}
    this.warn('the server was restored from a backup; the vault is syncing again from the start')
    return true
  }

  absorb(rep: Reply): void {
    for (const op of rep.ops ?? []) {
      S.apply(this.app, op)
      this.receive(op.ts)
    }
    for (const p of rep.purged ?? []) S.purge(this.app, p.entity, p.entityId)
    if (rep.backfillSeq && rep.backfillSeq > 0) this.st.backfill_ack = rep.backfillSeq
    else this.st.cursor = rep.cursor
    this.st.shared = (rep.memberships ?? []).map((m) => m.projectId)
    this.observe(rep.serverTime)
  }

  /** Sends ops in batches, re-stamping ops refused for clock skew (docs/sync.md "Clocks"). */
  async push(ops: S.Op[]): Promise<void> {
    while (ops.length > 0) {
      let batch = ops.slice(0, 500)
      ops = ops.slice(500)
      for (let attempt = 0; ; attempt++) {
        let rep = await this.o.transport.exchange(this.request(batch))
        this.absorb(rep)
        const skewed: S.Op[] = []
        const byID = new Map(batch.map((op) => [op.id, op]))
        for (const r of rep.rejected ?? []) {
          const op = byID.get(r.id)
          if (!op) continue
          if (r.reason === 'clock_skew') {
            skewed.push(op)
            continue
          }
          this.warn(`the server refused the ${op.field} of ${op.entity} ${short(op.entityId)} (${r.reason})`)
          this.refused.add(op.id)
        }
        while (rep.hasMore) {
          rep = await this.o.transport.exchange(this.request([]))
          this.absorb(rep)
        }
        if (skewed.length === 0 || attempt >= 3) break
        const stamps = new Map<number, number>()
        batch = skewed.map((op) => {
          let ts = stamps.get(op.ts)
          if (ts === undefined) {
            ts = this.next()
            stamps.set(op.ts, ts)
          }
          this.stamped.set(op.id, ts)
          return { ...op, ts }
        })
      }
    }
  }

  // ---- build (plan.go) ----

  /** The pending values as ops, one timestamp per entity; content sealed for an encrypted account outside shared projects. */
  async build(): Promise<S.Op[]> {
    const ops: S.Op[] = []
    for (const key of this.order) {
      const i = key.indexOf(':')
      const entity = key.slice(0, i)
      const id = key.slice(i + 1)
      const b = this.peek(entity, id)
      if (!b || b.size === 0) continue
      const ts = this.next()
      for (const f of sortedKeys(b)) {
        const value = b.get(f)
        const base = S.get(this.base, entity, id)?.[f]
        const baseText = `${base ? goJSON(base.v) : ''}@${base ? base.t : 0}@${base ? base.d : ''}`
        const oid = opID(this.st.device, entity, id, f, baseText, this.fresh.has(key) ? null : goJSON(value))
        let out = value
        if (typeof value === 'string' && this.sealing(entity, id, f, b)) {
          try {
            const sealed = await this.o.crypter!.seal(entity, id, f, value, ts)
            this.plain.set(`${entity}\0${id}\0${f}\0${sealed}`, value)
            out = sealed
          } catch {
            this.warn(`could not encrypt the ${f} of ${entity} ${short(id)}; it is not sent`)
            continue
          }
        }
        ops.push({ id: oid, entity, entityId: id, field: f, value: out, ts, device: this.st.device })
      }
    }
    return ops
  }

  sealing(entity: string, id: string, field: string, b: Body): boolean {
    if (!this.o.crypter || !isContentField(entity as Entity, field)) return false
    let project = ''
    if (entity === 'project') project = id
    else if (entity === 'task' || entity === 'section') {
      project = S.str(S.get(this.app, entity, id), 'project_id')
      const p = b.get('project_id')
      if (typeof p === 'string') project = p
    } else if (entity === 'time_entry') {
      let task = S.str(S.get(this.app, entity, id), 'task_id')
      const t = b.get('task_id')
      if (typeof t === 'string') task = t
      project = S.str(S.get(this.app, 'task', task), 'project_id')
      const p = this.peek('task', task)?.get('project_id')
      if (typeof p === 'string') project = p
    }
    return this.scopeOf(project) === ''
  }

  // ---- scan (engine.go) ----

  async scan(): Promise<void> {
    const files = this.o.files
    const all = await files.list()
    const onDisk = new Set(all)
    // Notes/ holds the standalone notes `ot vault` syncs (vault-notes); they are no project files.
    const notes = this.st.notes || Object.keys(this.st.note_files ?? {}).length > 0
    const paths = all.filter((p) => vaultFile(p) && !(notes && p.startsWith(NOTES_DIR + '/'))).sort()
    if (this.whole) {
      for (const p of paths) if (excluded(this.whole, p)) this.kept.add(p)
      for (let i = paths.length - 1; i >= 0; i--) if (this.kept.has(paths[i])) paths.splice(i, 1)
    }
    for (const p of paths) {
      const text = await files.read(p)
      if (text !== null) this.disk.set(p, text)
    }
    for (const p of sortedKeys(this.st.files)) {
      if (this.disk.has(p)) continue
      if (onDisk.has(icloudPlaceholder(p))) {
        this.pending.add(p)
        this.event('skipped', p, '', `skipped ${p}: it is not downloaded to this device yet`)
      }
    }
    for (const p of sortedKeys(this.disk)) {
      const text = this.disk.get(p)!
      const fs = own(this.st.files, p) ? this.st.files[p] : undefined
      if (fs && fs.hash === hashOf(text)) continue
      if (this.whole && utf8(text).length > MAX_FILE_BYTES) {
        // A big note in a whole vault is left alone, not a stop (engine.go scan).
        this.warn(`${p} is larger than 1 MB; its task lines are not synced`)
        this.disk.delete(p)
        this.kept.add(p)
        continue
      }
      if (this.whole && text.includes('\uFFFD')) {
        // Rewriting it could change bytes that are not text (engine.go scan).
        this.warn(`${p} is not plain UTF-8 text; its task lines are not synced`)
        this.disk.delete(p)
        this.kept.add(p)
        continue
      }
      if (utf8(text).length > MAX_FILE_BYTES) throw new LimitError(`${p} is larger than 1 MB, the limit for a vault file`)
      let lines = 0
      for (const l of text.split('\n')) if (isTaskLine(l)) lines++
      if (lines > MAX_FILE_LINES && this.whole) {
        this.warn(`${p} holds ${lines} task lines, more than ${MAX_FILE_LINES}; its task lines are not synced`)
        this.disk.delete(p)
        this.kept.add(p)
        continue
      }
      if (lines > MAX_FILE_LINES) throw new LimitError(`${p} holds ${lines} task lines; the limit for a vault file is ${MAX_FILE_LINES}`)
      this.changed.add(p)
    }
  }

  /**
   * The vault files that look like an editor's first save step (engine.go
   * halfSaved): empty now, holding text when the last sync wrote them, and not
   * emptied because all their lines moved to other files. A held file stays
   * held while it is empty, up to HALF_SAVED_HOLD from its first hold; then it
   * was emptied on purpose and syncs as it is.
   */
  halfSaved(): string[] {
    const out: string[] = []
    const empty = hashOf('')
    const now = this.o.now()
    for (const p of sortedKeys(this.disk)) {
      const fs = own(this.st.files, p) ? this.st.files[p] : undefined
      const text = this.disk.get(p)!
      if (!fs || fs.hash === empty || (fs.hash !== '' && fs.hash === hashOf(text))) continue
      // A whole vault holds only emptied notes (engine.go halfSaved).
      if (text !== '' && (this.st.whole || !cutShort(text, fs))) continue
      // An empty file is held unless every task it lost is in another file (a
      // move); a file cut short only when it lost a task line that is in no
      // other file (engine.go halfSaved).
      const [missing, elsewhere] = this.lostLines(p, text)
      if ((text === '' && missing > 0 && elsewhere) || (text !== '' && (missing === 0 || elsewhere))) continue
      if (fs.hash === '' && fs.held && now >= fs.held && now - fs.held < HALF_SAVED_HOLD) this.held.set(p, fs.held)
      else if (fs.hash !== '') this.held.set(p, now)
      else continue
      out.push(p)
    }
    return out
  }

  /**
   * The tasks printed in file p that cur (the file now) no longer holds, and
   * whether every one of them is in another file (engine.go lostLines).
   */
  private lostLines(p: string, cur: string): [number, boolean] {
    let missing = 0
    let elsewhere = true
    for (const [id, at] of Object.entries(this.st.printed)) {
      if (at !== p) continue
      const mark = `🆔 ${id}`
      if (cur.includes(mark)) continue
      missing++
      let found = false
      for (const [q, text] of this.disk) if (q !== p && text.includes(mark)) { found = true; break }
      if (!found) elsewhere = false
    }
    return [missing, elsewhere]
  }

  /** The app becomes the base, except the rows of files a read-only run or a missing download left pending. */
  saveBase(): void {
    const next = S.clone(this.app)
    // A half-saved file's base is held in st.held instead (engine.go saveBase,
    // holdRaced): the store takes the app's values, so a change made in the app
    // while the file is held still counts as one once the save is read.
    const heldFile = (p: string) => this.held.has(p) || this.raced.has(p)
    const pendingFile = new Set([...this.pending].filter((p) => !heldFile(p)))
    if (this.o.readOnly) for (const p of this.changed) pendingFile.add(p)
    const keep = (entity: string, id: string) => {
      const row = S.get(this.base, entity, id)
      if (row === undefined) return
      next[entity] ??= {}
      next[entity][id] = row
    }
    for (const id of Object.keys(this.st.printed)) if (pendingFile.has(this.st.printed[id])) keep('task', id)
    for (const p of pendingFile) {
      const fs = own(this.st.files, p) ? this.st.files[p] : undefined
      if (fs && fs.project !== '') keep('project', fs.project)
    }
    this.st.store = next
    const held: S.Store = {}
    const hold = (entity: string, id: string) => {
      const row = S.get(this.base, entity, id)
      if (row === undefined) return
      held[entity] ??= {}
      held[entity][id] = row
    }
    for (const id of Object.keys(this.st.printed)) if (heldFile(this.st.printed[id])) hold('task', id)
    for (const p of sortedKeys(this.st.files)) {
      const fs = this.st.files[p]
      if (heldFile(p) && fs.project !== '') hold('project', fs.project)
    }
    if (Object.keys(held).length > 0) this.st.held = held
    else delete this.st.held
  }

  /** The tasks the vault prints: open tasks of live projects and the Inbox, and completed ones that keep their line. */
  countTasks(s: S.Store): number {
    const v = new View(s, null, 'UTC', new Set())
    let n = 0
    for (const id of S.ids(s, 'task')) {
      const r = S.get(s, 'task', id)
      if (!S.live(r)) continue
      const p = S.str(r, 'project_id')
      if (p !== '' && !v.projectLive(p)) continue
      if (S.isSet(r, 'completed_at') && !(own(this.st.printed, id) && this.st.printed[id] !== '')) continue
      n++
    }
    return n
  }
}

/** The folder of standalone notes (internal/vault.NotesDir). */
export const NOTES_DIR = 'Notes'

/** A file the vault reads: `.md` outside hidden folders, not a conflict file. */
export function vaultFile(rel: string): boolean {
  if (!rel.endsWith('.md') || rel.endsWith('.conflict.md')) return false
  return !rel.split('/').some((part) => part.startsWith('.'))
}

/** The file iCloud leaves for a file it has not downloaded: `.<name>.icloud` beside it. */
export function icloudPlaceholder(p: string): string {
  const i = p.lastIndexOf('/')
  return i < 0 ? `.${p}.icloud` : `${p.slice(0, i)}/.${p.slice(i + 1)}.icloud`
}

/** Runs one sync of the vault (internal/vault.Sync). */
export async function sync(o: Options): Promise<Report> {
  const st = o.state ?? (await loadState(o.files))
  if (st.tasknotes !== undefined && st.tasknotes !== null) throw new TaskNotesError('This folder has a TaskNotes folder linked; keep syncing it with `ot vault`.')
  // The plugin does not keep notes: `ot vault` pulls them again from the start
  // on its next sync (vault-notes D5).
  if (st.notes) st.notes_seeded = undefined
  let taken = false
  const owned = checkOwner(st, o.owner, o.now(), o.zone)
  if (owned) {
    if (!o.takeOver) throw owned
    takeOver(st, (o.newDevice ?? randomDevice)())
    taken = true
  }
  const e = new Engine(o, st)
  e.takeOver = taken
  if (st.whole) e.whole = await loadWholeConfig(o.files, st.exclude ?? [])
  await e.scan()
  // A file that held text when the sync last wrote it and is empty now, or cut
  // short of it, is an editor's save in progress (engine.go halfSaved): held
  // like a file not downloaded yet, neither read nor written, its base kept.
  for (const p of e.halfSaved()) {
    const empty = e.disk.get(p) === ''
    e.disk.delete(p)
    e.changed.delete(p)
    e.pending.add(p)
    if (empty) e.event('skipped', p, '', `skipped ${p}: it is empty, as while a file is being saved; the next sync reads it`)
    else e.event('skipped', p, '', `skipped ${p}: it ends short of what was written, as while a file is being saved; the next sync reads it`)
  }
  await e.pull()
  if (st.whole) e.appChanged = changedInApp(e)
  await e.openAll(e.base)
  await e.openAll(e.app)
  if (!o.readOnly && st.whole) await mergeWhole(e)
  else if (!o.readOnly) await merge(e)
  e.ops = [...e.reseed, ...(await e.build())]
  const trial = S.clone(e.app)
  for (const op of e.ops) S.apply(trial, op)
  const n = e.countTasks(trial)
  if (n > MAX_TASKS) throw new LimitError(`the vault would hold ${n} tasks; the limit is ${MAX_TASKS}`)
  if (o.dryRun) {
    if (e.ops.length > 0) e.rep.planned = e.ops
    e.app = trial
    await (st.whole ? planWhole(e, true) : plan(e, true))
    const te = st.whole && !o.allowTrash ? trashBrake(e, trial) : null
    if (te) e.warn(`${te.message.replace(/; nothing was changed$/, '')}; it stops until you allow it`)
    e.rep.cursor = e.startCursor
    return e.rep
  }
  if (st.whole && !o.allowTrash) {
    const te = trashBrake(e, trial)
    if (te) throw te
  }
  if (!o.readOnly && e.ops.length > 0) await e.push(e.ops)
  for (const op of e.ops) {
    if (e.refused.has(op.id)) continue
    const ts = e.stamped.get(op.id)
    S.apply(e.app, ts === undefined ? op : { ...op, ts })
  }
  await e.openAll(e.app)
  await (st.whole ? planWhole(e, false) : plan(e, false))
  e.saveBase()
  st.initialized = true
  if (o.owner) {
    st.owner = { ...o.owner }
    st.lease_until = o.now() + LEASE_MS
  }
  await saveState(o.files, st)
  e.rep.cursor = st.cursor
  return e.rep
}
