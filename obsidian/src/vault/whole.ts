// Whole-vault mode (internal/vault/whole.go, OpenSpec change
// obsidian-whole-vault): the folder is a person's whole Obsidian vault. Its
// folders are projects, task lines stay in the notes where they are written,
// and a sync changes only task lines: it adds the 🆔 of a new line and
// rewrites a line whose task changed in the app, every other byte as it was.
// It writes one file of its own, OpenTodo.md, for tasks made in the app.
import { goFields, goTrim, isTaskLine, parseDoc, walk, type Node } from './doc'
import type { Engine } from './engine'
import { byteOrder, goQuote, hashOf, own, sortedKeys, utf8 } from './gojson'
import { isTag, parseLine, printLine, type Line } from './line'
import { placeTasks, removedLines } from './merge'
import * as S from './store'
import { STATE_DIR } from './state'
import { mergeTask, nullable, type MergeRun } from './task'
import { TrashError, type FileAdapter, type FileState } from './types'
import { defaultColor, sortByPosition, type View } from './view'

export const WHOLE_FILE = 'OpenTodo.md'
export const MAX_TRASH = 20
export const BACKUP_DIR = `${STATE_DIR}/backup`

const PROJECT_FIELD = /\[project::[ \t]*([^[\]]*)\]/
const CODE_FENCE = /^[ \t]*(```|~~~)/

export interface WholeConfig {
  exclude: string[]
  filter: string
  textFilter: string
}

async function readJSON(files: FileAdapter, rel: string): Promise<Record<string, unknown>> {
  const raw = await files.read(rel)
  if (raw === null) return {}
  try {
    const v = JSON.parse(raw) as unknown
    return v !== null && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

const strOf = (v: unknown) => (typeof v === 'string' ? v : '')

/** The templates folders, Obsidian's excluded files and the Tasks plugin's global filter (whole.go loadWholeConfig). */
export async function loadWholeConfig(files: FileAdapter, own: string[]): Promise<WholeConfig> {
  const c: WholeConfig = { exclude: [], filter: '', textFilter: '' }
  const add = (p: string) => {
    const t = goTrim(p.replace(/\\/g, '/')).replace(/^\/+|\/+$/g, '')
    if (t !== '' && !c.exclude.includes(t)) c.exclude.push(t)
  }
  add(strOf((await readJSON(files, '.obsidian/templates.json')).folder))
  add(strOf((await readJSON(files, '.obsidian/plugins/templater-obsidian/data.json')).templates_folder))
  const ignore = (await readJSON(files, '.obsidian/app.json')).userIgnoreFilters
  if (Array.isArray(ignore)) for (const f of ignore) if (typeof f === 'string' && !f.startsWith('/')) add(f)
  for (const f of own) add(f)
  const f = goTrim(strOf((await readJSON(files, '.obsidian/plugins/obsidian-tasks-plugin/data.json')).globalFilter))
  if (f.startsWith('#') && isTag(f.slice(1))) c.filter = f.slice(1).toLowerCase()
  else if (f !== '') c.textFilter = f
  return c
}

export function excluded(c: WholeConfig, p: string): boolean {
  return c.exclude.some((x) => p === x || p.startsWith(x + '/'))
}

function keeps(c: WholeConfig, content: string): boolean {
  if (c.textFilter !== '') return content.includes(c.textFilter)
  if (c.filter === '') return true
  return parseLine('', false, content).tags.some((t) => t.toLowerCase() === c.filter)
}

/** Which lines of a note are task lines a whole vault reads: not in code blocks or quotes, passing the global filter. */
function taskLines(c: WholeConfig, lines: string[]): boolean[] {
  const out = new Array<boolean>(lines.length).fill(false)
  let fence = ''
  lines.forEach((raw, i) => {
    const l = raw.endsWith('\r') ? raw.slice(0, -1) : raw
    const m = CODE_FENCE.exec(l)
    if (m) {
      if (fence === '') fence = m[1]
      else if (fence === m[1]) fence = ''
      return
    }
    if (fence !== '' || l.replace(/^[ \t]+/, '').startsWith('>')) return
    const t = isTaskLine(l)
    out[i] = t !== null && keeps(c, t.content)
  })
  return out
}

function maskNote(c: WholeConfig, text: string): string {
  const lines = text.split('\n')
  const keep = taskLines(c, lines)
  lines.forEach((l, i) => {
    if (isTaskLine(l.endsWith('\r') ? l.slice(0, -1) : l) !== null && !keep[i]) lines[i] = ''
  })
  return lines.join('\n')
}

/** The text of a note's `project` property: a key of its front matter with one value on its line, quotes taken off (whole.go noteProjectValue). */
export function noteProjectValue(text: string): string | null {
  const lines = text.split('\n')
  if (lines[0].replace(/\r$/, '') !== '---') return null
  for (const raw of lines.slice(1)) {
    const l = raw.replace(/\r$/, '')
    if (l.replace(/[ \t]+$/, '') === '---') return null
    if (!l.startsWith('project:')) continue
    let val = l.slice('project:'.length).replace(/^[ \t]+|[ \t]+$/g, '')
    if (val.length >= 2 && (val[0] === '"' || val[0] === "'") && val[val.length - 1] === val[0]) val = goTrim(val.slice(1, -1))
    return val === '' ? null : val
  }
  return null
}

export const wholeDir = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '')
const baseName = (p: string) => p.slice(p.lastIndexOf('/') + 1)
const eqFold = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

function projectPath(v: View, id: string): string {
  const parts: string[] = []
  const seen = new Set<string>()
  for (let cur = id; cur !== '' && !seen.has(cur); cur = v.parentOf(cur)) {
    seen.add(cur)
    parts.unshift(v.text('project', cur, 'name'))
  }
  return parts.join('/')
}

const named = (v: View, id: string, name: string) => eqFold(goTrim(v.text('project', id, 'name')), goTrim(name))

function childNamed(v: View, parent: string, name: string): string {
  const found = S.ids(v.s, 'project').filter((id) => v.projectLive(id) && v.parentOf(id) === parent && named(v, id, name))
  sortByPosition(v.s, 'project', found)
  return found[0] ?? ''
}

function projectByPath(v: View, text: string): [string, boolean] {
  const t = goTrim(text).replace(/^\/+|\/+$/g, '')
  if (eqFold(t, 'inbox')) return ['', true]
  let cur = ''
  for (const part of t.split('/')) if ((cur = childNamed(v, cur, part)) === '') break
  if (cur !== '') return [cur, true]
  const found = S.ids(v.s, 'project').filter((id) => v.projectLive(id) && named(v, id, t))
  return found.length === 1 ? [found[0], true] : ['', false]
}

function takeProjectField(l: Line): string | null {
  const m = PROJECT_FIELD.exec(l.trailing)
  if (!m) return null
  l.trailing = goFields(l.trailing.slice(0, m.index) + ' ' + l.trailing.slice(m.index + m[0].length)).join(' ')
  return goTrim(m[1])
}

function dropFilter(c: WholeConfig, l: Line): void {
  if (c.filter !== '') l.tags = l.tags.filter((t) => t.toLowerCase() !== c.filter)
}

function wholeFolder(e: Engine, m: MergeRun, dir: string): string {
  if (dir === '') return ''
  const folders = (e.st.folders ??= {})
  const known = folders[dir]
  if (known !== undefined && (m.av.projectLive(known) || e.fresh.has('project:' + known))) return known
  const parent = wholeFolder(e, m, wholeDir(dir))
  const name = baseName(dir)
  let pid = ''
  if (!e.fresh.has('project:' + parent)) pid = childNamed(m.av, parent, name)
  if (pid === '') {
    for (const d of sortedKeys(folders)) {
      const id = folders[d]
      if (e.fresh.has('project:' + id) && wholeDir(d) === wholeDir(dir) && eqFold(baseName(d), name)) pid = id
    }
  }
  if (pid === '') {
    pid = e.newID('project', 'whole', dir)
    let pos = 0
    for (const id of S.ids(e.app, 'project')) {
      const r = S.get(e.app, 'project', id)
      if (S.str(r, 'parent_id') === parent && S.num(r, 'position') >= pos) pos = S.num(r, 'position') + 1000
    }
    const b = e.body('project', pid)
    b.set('name', name)
    b.set('color', defaultColor(name))
    b.set('position', pos)
    b.set('archived', false)
    b.set('parent_id', nullable(parent))
    b.set('icon', null)
    b.set('created_at', e.nowMS())
    b.set('deleted_at', null)
    e.fresh.add('project:' + pid)
    e.event('project', dir, '', `created project ${goQuote(name)} for the folder ${dir}`)
  }
  folders[dir] = pid
  return pid
}

/** Parses the changed notes and merges their task lines (whole.go mergeWhole). */
export async function mergeWhole(e: Engine): Promise<void> {
  const av = e.view(e.app)
  const bv = e.view(e.base)
  const m: MergeRun = {
    av, bv, baseLayout: new Map(), labels: av.labelSlugs(), newLabels: new Map(), sections: new Map(),
    placed: new Map(), groups: new Map(), groupKeys: [], moved: new Set(),
  }
  e.parsed = new Map()
  e.fileOf = new Map()
  e.skip = new Set()
  const over = new Map<Node, string>()
  const c = e.whole!
  for (const p of [...e.changed].sort(byteOrder)) {
    const doc = parseDoc(maskNote(c, e.disk.get(p)!), () => false)
    let hasTasks = false
    const rest: Node[] = []
    walk(doc, (_b, _parent, n) => {
      hasTasks = true
      dropFilter(c, n.line)
      const val = takeProjectField(n.line)
      if (val !== null) {
        const [pid, found] = projectByPath(m.av, val)
        if (found) {
          over.set(n, pid)
          return
        }
        e.warn(`${p}: ${goQuote(n.line.title)}: [project:: ${val}] names no project; the line stays in its folder's project`)
      }
      rest.push(n)
    })
    // A note's `project` property is the project of its lines that name
    // none; the folder is then not made a project for this note (whole.go mergeWhole).
    let notePID = ''
    let noteHas = false
    const prop = noteProjectValue(e.disk.get(p)!)
    if (prop !== null && hasTasks) {
      ;[notePID, noteHas] = projectByPath(m.av, prop)
      if (!noteHas) e.warn(`${p}: the property project: ${prop} names no project; its lines stay in their folder's project`)
    }
    let pid = notePID
    if (noteHas) for (const n of rest) over.set(n, notePID)
    else if (hasTasks) pid = wholeFolder(e, m, wholeDir(p))
    doc.id = pid
    e.parsed.set(p, doc)
    e.fileOf.set(p, pid)
  }
  // A note gone from the vault is read as empty: its tasks go to the Trash,
  // under the brake, and come back if its lines do (whole.go mergeWhole).
  for (const p of sortedKeys(e.st.files)) {
    if (e.disk.has(p) || e.pending.has(p) || e.kept.has(p)) continue
    e.parsed.set(p, parseDoc('', () => false))
    e.fileOf.set(p, '')
  }
  placeTasks(e, m)
  for (const [id, pl] of m.placed) {
    // A sent line keeps its task where the app has it (whole.go mergeWhole).
    const pid = e.sent.has(id) ? S.str(S.get(e.app, 'task', id), 'project_id') : over.get(pl.node)
    if (pid !== undefined) m.placed.set(id, { ...pl, project: pid })
  }
  for (const id of sortedKeys(m.placed)) mergeTask(e, m, m.placed.get(id)!)
  removedLines(e, m)
  e.wholePlaced = new Map([...m.placed].map(([id, pl]) => [id, pl.path]))
}

function wholeFolderOf(e: Engine, pid: string): string | null {
  const folders = e.st.folders ?? {}
  const dirs = sortedKeys(folders).filter((d) => folders[d] === pid)
  for (const d of dirs) for (const p of e.disk.keys()) if (p.startsWith(d + '/')) return d
  return null
}

function lineKey(l: Line, project: string): string {
  const c: Line = { ...l, indent: '', id: '', tags: l.tags.map((t) => t.toLowerCase()).sort(byteOrder), blocked: [...l.blocked].sort(byteOrder) }
  return printLine(c) + '\x00' + project
}

/**
 * Puts back on a line printed again from the app what the app does not keep: dates and repeats it could not read
 * (when it had none before either), a created date, dependencies on unknown tasks and tag spelling; returns the
 * line's block id, which goes last (whole.go keepUnsaid).
 */
function keepUnsaid(e: Engine, want: Line, cur: Line, before: Line): string {
  if (want.due === '' && before.due === '' && cur.due !== '') want.due = cur.due
  if (want.start === '' && before.start === '' && cur.start !== '') want.start = cur.start
  if (want.deadline === '' && before.deadline === '' && cur.deadline !== '') want.deadline = cur.deadline
  if (want.recur === '' && before.recur === '' && cur.recur !== '') want.recur = cur.recur
  if (want.created === '') want.created = cur.created
  for (const id of cur.blocked) if (S.get(e.app, 'task', id) === undefined && !want.blocked.includes(id)) want.blocked.push(id)
  want.tags = want.tags.map((t) => cur.tags.find((x) => eqFold(x, t)) ?? t)
  const m = / \^[A-Za-z0-9-]+$/.exec(want.title)
  if (m && cur.title.endsWith(m[0])) {
    want.title = want.title.slice(0, -m[0].length)
    return m[0]
  }
  return ''
}

function patchNote(e: Engine, v: View, bv: View, labels: Map<string, string>, printed: Record<string, string>, p: string, text: string, folder: string): string | null {
  const c = e.whole!
  const lines = text.split('\n')
  const keep = taskLines(c, lines)
  const fresh = e.freshLines.get(p)
  const seen = new Map<string, number>()
  const claimed = new Set<string>()
  const cut = new Set<number>()
  let changed = false
  lines.forEach((raw, i) => {
    if (!keep[i]) return
    let cr = ''
    let l = raw
    if (l.endsWith('\r')) {
      cr = '\r'
      l = l.slice(0, -1)
    }
    const t = isTaskLine(l)!
    const cur = parseLine(t.indent, t.done, t.content, t.cancelled)
    const old = cur.id
    let id = cur.id
    let isFresh = false
    let sent = false
    if (id === '' || claimed.has(id) || printed[id] !== p) {
      const key = goTrim(l)
      seen.set(key, (seen.get(key) ?? 0) + 1)
      const f = fresh?.get(`${key}\x00${seen.get(key)}`)
      if (f !== undefined && f !== '') {
        // A line sent before with Send line got the id of its task: it is
        // written again from the app, with the id.
        id = f
        sent = e.sent.has(f)
        isFresh = !sent
      }
    }
    claimed.add(id)
    const r = S.get(e.app, 'task', id)
    if (!isFresh && trashedInApp(e, id) && printed[id] === p) {
      // Trashed or purged in the app since the last sync: the line goes (whole.go patchNote).
      cut.add(i)
      delete printed[id]
      changed = true
      e.event('removed', p, id, `took ${goQuote(cur.title)} out of ${p}: it is in the app's trash`)
      return
    }
    if (id === '' || !S.live(r) || printed[id] !== p) return
    dropFilter(c, cur)
    let curProject = folder
    const val = takeProjectField(cur)
    if (val !== null) {
      const [pid, found] = projectByPath(v, val)
      if (found) curProject = pid
    }
    const want = v.line(id, labels, cur.trailing)
    want.indent = t.indent
    const appProject = S.str(r, 'project_id')
    // Printed again only for a change made in the app (whole.go patchNote).
    if (!sent && (isFresh || !e.appChanged.has(id) || lineKey(cur, curProject) === lineKey(want, appProject))) {
      if (isFresh && old !== '') {
        lines[i] = l.replace(`🆔 ${old}`, `🆔 ${id}`) + cr
        changed = true
      } else if (isFresh) {
        lines[i] = l.replace(/[ \t]+$/, '') + ` 🆔 ${id}` + cr
        changed = true
      }
      return
    }
    if (appProject !== folder) want.trailing = goTrim(`${want.trailing} [project:: ${appProject === '' ? 'Inbox' : projectPath(v, appProject)}]`)
    // A sent line: the app's values win, nothing of the line is kept for a field the app leaves empty.
    const block = keepUnsaid(e, want, cur, sent ? cur : bv.line(id, labels, ''))
    if (c.filter !== '') want.tags.push(c.filter)
    lines[i] = printLine(want) + block + cr
    changed = true
  })
  if (!changed) return null
  const kept = lines.filter((_, i) => !cut.has(i))
  // A cut last line without a line end takes the line end before it, \r too.
  if (cut.has(lines.length - 1) && kept.length > 0) kept[kept.length - 1] = kept[kept.length - 1].replace(/\r$/, '')
  return kept.join('\n')
}

/** A task trashed or purged in the app since the last sync, not by this vault for a removed line (whole.go trashedInApp). */
function trashedInApp(e: Engine, id: string, app: S.Store = e.app): boolean {
  return id !== '' && S.live(S.get(e.base, 'task', id)) && !S.live(S.get(app, 'task', id)) && !e.st.gone?.[id]
}

/** Where each task's line is now: unchanged notes' lines of the last sync and those the merge placed (whole.go wholePrinted). */
function wholePrinted(e: Engine): Record<string, string> {
  const printed: Record<string, string> = {}
  for (const [id, p] of Object.entries(e.st.printed)) if ((e.disk.has(p) || e.pending.has(p) || e.kept.has(p)) && !e.changed.has(p)) printed[id] = p
  if (e.wholePlaced) for (const [id, p] of e.wholePlaced) printed[id] = p
  else for (const [id, p] of Object.entries(e.st.printed)) printed[id] = p
  return printed
}

/** The TrashError a whole-vault sync stops with, null within MAX_TRASH (whole.go trashBrake). */
export function trashBrake(e: Engine, trial: S.Store): TrashError | null {
  const n = trashCount(e.ops)
  let lines = 0
  // Counted on the app with this sync's ops (a reseed after a server restore
  // brings tasks back) and where the lines are now (a renamed note).
  for (const [id, p] of Object.entries(wholePrinted(e))) {
    const text = e.disk.get(p)
    if (text !== undefined && !e.pending.has(p) && trashedInApp(e, id, trial) && text.includes(`🆔 ${id}`)) lines++
  }
  return n + lines > MAX_TRASH ? new TrashError(n, lines) : null
}

function fileState(project: string, text: string): FileState {
  const fs: FileState = { project, hash: hashOf(text) }
  const size = utf8(text).length
  if (size > 0) fs.size = size
  return fs
}

/** Rewrites only the changed task lines of each note and adds tasks without a line to OpenTodo.md (whole.go planWhole). */
export async function planWhole(e: Engine, dry: boolean): Promise<void> {
  const v = e.view(e.app)
  const bv = e.view(e.base)
  const labels = v.labelSlugs()
  const c = e.whole!
  const folders = e.st.folders ?? {}
  const printed = wholePrinted(e)
  const look = new Set<string>(e.parsed.keys())
  for (const [id, p] of Object.entries(printed)) if (!S.rowEqual(S.get(e.base, 'task', id), S.get(e.app, 'task', id))) look.add(p)
  const folderPID = (p: string) => {
    const d = wholeDir(p)
    return d === '' ? '' : (folders[d] ?? '')
  }
  const writes = new Map<string, string>()
  for (const p of [...look].sort(byteOrder)) {
    const text = e.disk.get(p)
    if (text === undefined || e.pending.has(p) || (e.o.readOnly && e.changed.has(p))) continue
    const prop = noteProjectValue(text)
    const [notePID, noteHas] = prop === null ? ['', false] : projectByPath(v, prop)
    const out = patchNote(e, v, bv, labels, printed, p, text, noteHas ? notePID : folderPID(p))
    if (out !== null) writes.set(p, out)
  }
  const adds = new Map<string, string[]>()
  const ids: string[] = []
  for (const id of S.ids(e.app, 'task')) {
    const r = S.get(e.app, 'task', id)
    if (!S.live(r) || (printed[id] ?? '') !== '' || S.isSet(r, 'completed_at')) continue
    const pid = S.str(r, 'project_id')
    if (pid !== '' && !v.projectLive(pid)) continue
    ids.push(id)
  }
  const inSet = new Set(ids)
  const kids = new Map<string, string[]>()
  const tops: string[] = []
  for (const id of ids) {
    const r = S.get(e.app, 'task', id)
    const par = S.str(r, 'parent_id')
    if (par !== '' && inSet.has(par) && !v.cyclic(id) && S.str(S.get(e.app, 'task', par), 'project_id') === S.str(r, 'project_id')) {
      kids.set(par, [...(kids.get(par) ?? []), id])
      continue
    }
    tops.push(id)
  }
  sortByPosition(e.app, 'task', tops)
  const emit = (target: string, id: string, indent: string) => {
    const pid = S.str(S.get(e.app, 'task', id), 'project_id')
    const l = v.line(id, labels, (e.st.extra ?? {})[id] ?? '')
    l.indent = indent
    if (pid !== folderPID(target)) l.trailing = goTrim(`${l.trailing} [project:: ${projectPath(v, pid)}]`)
    if (c.filter !== '') l.tags.push(c.filter)
    if (!adds.has(target)) adds.set(target, [])
    adds.get(target)!.push(printLine(l))
    printed[id] = target
    const ks = [...(kids.get(id) ?? [])]
    sortByPosition(e.app, 'task', ks)
    for (const k of ks) emit(target, k, indent + '  ')
  }
  for (const id of tops) {
    let target = WHOLE_FILE
    const pid = S.str(S.get(e.app, 'task', id), 'project_id')
    if (pid !== '') {
      const d = wholeFolderOf(e, pid)
      if (d !== null) target = `${d}/${WHOLE_FILE}`
    }
    if (e.pending.has(target) || e.kept.has(target)) continue
    emit(target, id, '')
  }
  for (const target of sortedKeys(adds)) {
    let text = writes.get(target) ?? e.disk.get(target) ?? ''
    const eol = text.includes('\r\n') ? '\r\n' : '\n'
    if (text !== '' && !text.endsWith('\n')) text += eol
    const add = adds.get(target)!
    writes.set(target, text + add.join(eol) + eol)
    e.event('added', target, '', add.length === 1 ? `added 1 task from the app to ${target}` : `added ${add.length} tasks from the app to ${target}`)
  }
  const files: Record<string, FileState> = {}
  for (const [p, text] of e.disk) files[p] = fileState(folderPID(p), writes.get(p) ?? text)
  for (const [p, w] of writes) if (files[p] === undefined) files[p] = fileState(folderPID(p), w)
  for (const p of e.pending) {
    const { held: _was, ...rest } = e.st.files[p] ?? { project: '', hash: '' }
    const held = e.held.get(p)
    files[p] = held ? { ...rest, hash: '', held } : { ...rest, hash: '' }
  }
  for (const p of sortedKeys(e.st.files)) {
    // Notes not read keep their state; a read-only run leaves changed and gone notes to the next sync.
    if (e.kept.has(p) || (e.o.readOnly && (e.changed.has(p) || (!e.disk.has(p) && !e.pending.has(p))))) files[p] = e.st.files[p]
  }
  for (const p of [...writes.keys()]) {
    if (e.disk.get(p) !== writes.get(p)) e.rep.written++
    else writes.delete(p)
  }
  e.rep.projects = new Set(Object.values(folders)).size
  e.rep.tasks = Object.keys(printed).length
  if (dry) {
    const listed = [...writes.keys(), ...e.conf.keys()].sort(byteOrder)
    if (listed.length > 0) e.rep.files = listed
    return
  }
  const fa = e.o.files
  for (const p of sortedKeys(writes)) {
    const had = e.disk.get(p)
    if (had === undefined) continue
    if (!(await fa.exists(`${BACKUP_DIR}/${p}`))) await fa.write(`${BACKUP_DIR}/${p}`, had)
    e.event('written', p, '', `wrote ${p}`)
  }
  const printedBefore = e.st.printed
  e.st.printed = printed
  for (const p of sortedKeys(writes)) {
    if ((await fa.write(p, writes.get(p)!, e.disk.get(p) ?? null)) !== false) continue
    e.raced.add(p)
    e.rep.written--
    e.event('skipped', p, '', `skipped ${p}: it was saved while the sync ran; the next sync merges it`)
    await giveFreshIDs(e, p)
  }
  keepRaced(e, files, printedBefore)
  for (const cp of sortedKeys(e.conf)) {
    let prev = (await fa.read(cp)) ?? ''
    if (prev.length > 0 && !prev.endsWith('\n')) prev += '\n'
    await fa.write(cp, prev + e.conf.get(cp)!.join('\n') + '\n')
  }
  e.st.files = files
  for (const id of Object.keys(e.st.gone ?? {})) {
    const r = S.get(e.app, 'task', id)
    if (r === undefined || S.live(r)) delete e.st.gone![id]
  }
}

/** Writes into a note saved during the run the ids this run gave its new lines, by text and occurrence (plan.go giveFreshIDs). */
async function giveFreshIDs(e: Engine, p: string): Promise<void> {
  const fresh = e.freshLines.get(p)
  if (!fresh || fresh.size === 0) return
  const cur = await e.o.files.read(p)
  if (cur === null) return
  const lines = cur.split('\n')
  // Only the lines the whole vault reads, as when the ids were given (plan.go giveFreshIDs).
  const keep = taskLines(e.whole!, lines)
  const seen = new Map<string, number>()
  let given = false
  lines.forEach((l, i) => {
    if (!keep[i]) return
    const bare = l.endsWith('\r') ? l.slice(0, -1) : l
    const t = isTaskLine(bare)
    if (!t || parseLine(t.indent, t.done, t.content).id !== '') return
    const raw = goTrim(l)
    seen.set(raw, (seen.get(raw) ?? 0) + 1)
    const id = fresh.get(`${raw}\x00${seen.get(raw)}`)
    if (id === undefined || id === '') return
    lines[i] = bare.replace(/[ \t]+$/, '') + ` 🆔 ${id}` + (l.endsWith('\r') ? '\r' : '')
    given = true
  })
  if (given) await e.o.files.write(p, lines.join('\n'), cur)
}

/** A note saved while the sync wrote it keeps its last state and lines, read again next sync (plan.go keepRaced). */
function keepRaced(e: Engine, files: Record<string, FileState>, printedBefore: Record<string, string>): void {
  if (e.raced.size === 0) return
  for (const p of e.raced) {
    if (own(e.st.files, p)) files[p] = e.st.files[p]
    else if (files[p] !== undefined) files[p] = { ...files[p], hash: '' }
  }
  for (const [id, p] of Object.entries(e.st.printed)) {
    if (!e.raced.has(p)) continue
    const before = printedBefore[id] ?? ''
    if (before !== '') e.st.printed[id] = before
    else delete e.st.printed[id]
  }
  for (const [id, p] of Object.entries(printedBefore)) if (e.raced.has(p)) e.st.printed[id] = p
}

/** The tasks whose row changed since the last sync: only their lines are printed again (whole.go changedInApp). */
export function changedInApp(e: Engine): Set<string> {
  const out = new Set<string>()
  for (const id of S.ids(e.app, 'task')) if (!S.rowEqual(S.get(e.base, 'task', id), S.get(e.app, 'task', id))) out.add(id)
  return out
}

/** The tasks the ops trash. */
export function trashCount(ops: S.Op[]): number {
  return ops.filter((op) => op.entity === 'task' && op.field === 'deleted_at' && op.value !== null && op.value !== undefined).length
}
