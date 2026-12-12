// Who else has a note open, and where their caret is (OpenSpec change
// notes-presence). Only in a shared project: a personal note has nobody else, and
// an encrypted account seals personal notes, so no word of one ever leaves the
// device this way. While the note is open the editor says where its caret is,
// at most five times a second and every 15 seconds; the server tells the others
// through the live stream and forgets a device that goes quiet. Lazy chunk.
import { request } from './api'
import { createStore } from './store'

/** Where a caret is: its position, and a little of the text around it to find it in a changed note. */
export interface CaretState {
  pos: number
  before: string
  after: string
  /** A selection's other end, when there is one. */
  head?: number
}

export interface PresentClient {
  client: string
  user_id: string
  name: string
  state?: Partial<CaretState>
}

/** How much text goes either side of the caret. */
export const CONTEXT_CHARS = 24
/** The window event lib/sync dispatches for each presence event of the live stream. */
export const PRESENCE_EVENT = 'opentodo:presence'
const HEARTBEAT_MS = 15_000
const THROTTLE_MS = 200

const rooms = createStore<Record<string, PresentClient[]>>('note presence', {})

/** The others in a note, as last heard. */
export const usePresence = (noteId: string): PresentClient[] => rooms.use()[noteId] ?? NONE
const NONE: PresentClient[] = []
/** The others in a note, now. @internal */
export const presenceNow = (noteId: string): PresentClient[] => rooms.get()[noteId] ?? NONE

function setRoom(noteId: string, clients: PresentClient[], self: string): void {
  rooms.update((cur) => ({ ...cur, [noteId]: clients.filter((c) => c.client !== self) }))
}

function newClientId(): string {
  const b = new Uint8Array(9)
  crypto.getRandomValues(b)
  return `c${Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')}`
}

export interface PresenceHandle {
  /** The caret moved: tell the others, at most five times a second. */
  move(state: CaretState): void
  /** The note closed. */
  leave(): void
}

/** Joins a note's presence. `send` is replaceable for tests. */
export function joinNote(noteId: string, send: (method: 'PUT' | 'DELETE', path: string, body?: unknown) => Promise<{ clients?: PresentClient[] }> = (m, p, b) => request(m, p, b)): PresenceHandle {
  const self = newClientId()
  const path = `/api/v1/notes/${encodeURIComponent(noteId)}/presence`
  let state: CaretState | null = null
  let last = 0
  let pending: ReturnType<typeof setTimeout> | undefined
  let gone = false
  const put = () => {
    if (gone) return
    pending = undefined
    last = Date.now()
    void send('PUT', path, { client: self, ...(state ? { state } : {}) }).then((r) => { if (!gone && r.clients) setRoom(noteId, r.clients, self) }, () => undefined)
  }
  // The live stream's presence events, as lib/sync tells them to every tab.
  const onEvent = (e: Event) => {
    try {
      const ev = JSON.parse((e as CustomEvent<string>).detail) as { note?: string; clients?: PresentClient[] }
      if (ev.note === noteId && Array.isArray(ev.clients)) setRoom(noteId, ev.clients, self)
    } catch { /* a malformed event is ignored */ }
  }
  addEventListener(PRESENCE_EVENT, onEvent)
  const stop = () => removeEventListener(PRESENCE_EVENT, onEvent)
  put()
  const beat = setInterval(put, HEARTBEAT_MS)
  return {
    move(next) {
      state = next
      if (pending || gone) return
      pending = setTimeout(put, Math.max(0, THROTTLE_MS - (Date.now() - last)))
    },
    leave() {
      if (gone) return
      gone = true
      clearInterval(beat)
      clearTimeout(pending)
      stop()
      rooms.update((cur) => { const { [noteId]: _, ...rest } = cur; return rest })
      void send('DELETE', `${path}?client=${self}`).catch(() => undefined)
    },
  }
}

/**
 * Finds a remote caret in this device's copy of the note: the position whose
 * surrounding text matches best, nearest the position sent; else the position
 * itself, clamped to the text.
 */
export function locateCaret(text: string, s: Partial<CaretState>): number {
  const pos = Math.max(0, Math.min(text.length, s.pos ?? 0))
  const before = s.before ?? ''
  const after = s.after ?? ''
  if (!before && !after) return pos
  let best = -1
  let bestScore = -1
  const needle = before + after
  for (let at = text.indexOf(needle); at !== -1; at = text.indexOf(needle, at + 1)) {
    const c = at + before.length
    const score = 1e9 - Math.abs(c - pos)
    if (score > bestScore) { best = c; bestScore = score }
  }
  if (best >= 0) return best
  // The text around it changed: the nearer half that still matches.
  for (const [part, shift] of [[before.slice(-8), before.slice(-8).length], [after.slice(0, 8), 0]] as const) {
    if (!part) continue
    for (let at = text.indexOf(part); at !== -1; at = text.indexOf(part, at + 1)) {
      const c = at + shift
      const score = 1e6 - Math.abs(c - pos)
      if (score > bestScore) { best = c; bestScore = score }
    }
  }
  return best >= 0 ? best : pos
}
