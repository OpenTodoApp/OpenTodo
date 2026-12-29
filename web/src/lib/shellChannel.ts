// The version 2 channel (OpenSpec change bridge-contract, design D4 to D7): a shell's native
// surfaces ask the web app for views, subscribe to them, send intents and exchange events,
// as JSON envelopes checked against the bridge contract (mobile/contract/schema/channel.json).
// Loaded lazily, only in a shell that lists `surfaces` and reports its `schema`: it carries
// the contract's validator, which stays out of the first load.
import { CHANNEL, DEFS, validate } from '../generated/bridgeSchema'
import { resettable } from './moduleState'
import { channelState, setChannelState } from './shellChannelState'
import type { ChannelEvents, ChannelViews, ShellChannelErrorCode, ShellChannelMessage, ShellIntentResult } from '../generated/bridge'

/** A message is at most this many bytes (D4). */
export const MAX_MESSAGE = 512 * 1024
/** At most this many subscriptions are open at once (D4). */
export const MAX_SUBSCRIPTIONS = 16
/** A repeated intent id is answered with its first answer for this long (D6)… */
export const INTENT_MEMORY_MS = 10 * 60_000
/** …and for at most this many ids. */
export const INTENT_MEMORY = 200
/** At most one push per subscription per frame (D5). */
export const FRAME_MS = 16

type Data = Record<string, unknown>
type Json = Data | undefined

/**
 * A view provider (D5): calls `emit` with the view's value now or soon, and again whenever it
 * may have changed; returns the function that stops it. The channel sends a value only when it
 * differs from the last one sent.
 */
/** A view's source: called per subscription with its emit and the subscribe's arguments (the `list` view's route); returns the stop. */
/**
 * A view's provider (D5): `emit` sends each value; `fail` answers that it has none to give (its
 * task is gone, the account is locked), before the first value only, and ends the subscription.
 */
export type ViewProvider = (emit: (data: Data) => void, args?: Data, fail?: (code: ShellChannelErrorCode, message?: string) => void) => () => void

/** An intent handler (D6): applies the intent, or answers why not. */
export type IntentHandler = (args: Data | undefined) => Promise<ShellIntentResult | { error: ShellChannelErrorCode; message?: string }>

/** Why a message was dropped, counted for Diagnostics (task 3.6). */
export type DropReason = 'size' | 'json' | 'invalid' | 'kind' | 'version'

export interface ChannelOptions {
  /** The contract version the shell was generated from: nothing newer is sent to it. */
  schema: number
  /** Hands one JSON message to the shell. */
  send: (json: string) => void
  /** The clock, for the intent memory. */
  now?: () => number
  /** Runs `fn` after a frame: one push per subscription per frame. */
  later?: (fn: () => void) => void
}

export interface ShellChannel {
  /** A JSON message from the shell. */
  receive(json: string): void
  /** Registers the provider of a view; replaces an earlier one. */
  view<K extends keyof ChannelViews & string>(name: K, provider: ViewProvider): void
  /** Registers the handler of an intent. */
  intent(name: string, handler: IntentHandler): void
  /** Sends an event to the shell; a name newer than the shell's schema is not sent. */
  event<K extends keyof ChannelEvents & string>(name: K, ...data: ChannelEvents[K]['data'] extends undefined ? [] : [ChannelEvents[K]['data']]): void
  /** Listens for an event from the shell. */
  on(name: string, fn: (data: Data | undefined) => void): () => void
  /** Ends every subscription. */
  close(): void
  /** Messages dropped so far, by reason (D4: logged locally, shown in Diagnostics). */
  readonly dropped: Readonly<Record<DropReason, number>>
  /** Subscriptions open now. */
  readonly subscriptions: number
}

interface Subscription {
  stop: () => void
  seq: number
  last: string | null
  pending: Data | null
  scheduled: boolean
  answered: boolean
}

export function createShellChannel(o: ChannelOptions): ShellChannel {
  const now = o.now ?? Date.now
  const later = o.later ?? ((fn) => void setTimeout(fn, FRAME_MS))
  const views = new Map<string, ViewProvider>()
  const intents = new Map<string, IntentHandler>()
  const listeners = new Map<string, Set<(data: Data | undefined) => void>>()
  const subs = new Map<string, Subscription>()
  const answers = new Map<string, { at: number; answer: Promise<ShellChannelMessage> }>()
  const dropped: Record<DropReason, number> = { size: 0, json: 0, invalid: 0, kind: 0, version: 0 }
  let eventId = 0

  const drop = (reason: DropReason, detail: string) => {
    dropped[reason]++
    const was = channelState()
    if (was.open) setChannelState({ ...was, dropped: { ...dropped } })
    console.warn(`shell channel: dropped (${reason}) ${detail}`)
  }

  const post = (m: ShellChannelMessage) => {
    const json = JSON.stringify(m)
    if (new TextEncoder().encode(json).length > MAX_MESSAGE) {
      // A view over the limit is answered with an error instead (D4: paged by section later).
      if (m.kind === 'answer' || m.kind === 'push') {
        o.send(JSON.stringify({ v: 2, id: m.id, kind: 'answer', error: { code: 'limit', message: 'over 512 KB' } } satisfies ShellChannelMessage))
      }
      drop('size', `${m.kind} ${m.name ?? m.id}`)
      return
    }
    o.send(json)
  }
  const fail = (id: string, code: ShellChannelErrorCode, message: string): ShellChannelMessage => ({ v: 2, id, kind: 'answer', error: { code, message } })

  const entryOf = (group: 'views' | 'intents' | 'events', name: string | undefined) => {
    const e = name !== undefined ? CHANNEL[group][name] : undefined
    return e && e.since <= o.schema ? e : undefined
  }

  /** Checks `data` against the definition the entry names, as the shell will read it. */
  const fits = (def: string | undefined, data: Json): string | null => {
    if (!def) return data === undefined ? null : 'takes no data'
    return data === undefined ? 'missing data' : validate(def, data)
  }

  const subscribe = (id: string, name: string, once: boolean, args?: Data) => {
    const def = entryOf('views', name)!.data
    const sub: Subscription = { stop: () => {}, seq: 0, last: null, pending: null, scheduled: false, answered: false }
    const flush = () => {
      sub.scheduled = false
      const data = sub.pending
      sub.pending = null
      if (!data || (!once && subs.get(id) !== sub)) return
      const pruned = prune(def!, data, o.schema) as Data
      const text = JSON.stringify(pruned)
      if (text === sub.last) return
      const problem = fits(def, pruned)
      if (problem) {
        // A provider bug: never hand the shell what it cannot read.
        console.error(`shell channel: view ${name}: ${problem}`)
        if (!sub.answered) { sub.answered = true; post(fail(id, 'invalid', problem)) }
        return
      }
      sub.last = text
      if (!sub.answered) {
        sub.answered = true
        post({ v: 2, id, kind: 'answer', ...(once ? {} : { seq: 0 }), data: pruned })
        if (once) sub.stop()
      } else {
        post({ v: 2, id, kind: 'push', name, seq: ++sub.seq, data: pruned })
      }
    }
    const emit = (data: Data) => {
      if (once && sub.answered) return
      sub.pending = data
      if (!sub.answered && !sub.scheduled) {
        // The first value goes out at once: a surface waits for it.
        flush()
        return
      }
      if (!sub.scheduled) { sub.scheduled = true; later(flush) }
    }
    if (!once) subs.set(id, sub)
    let stopped = false
    let stop: (() => void) | undefined
    sub.stop = () => { stopped = true; stop?.() }
    const failed = (code: ShellChannelErrorCode, message = '') => {
      if (sub.answered) return
      sub.answered = true
      if (!once) subs.delete(id)
      post(fail(id, code, message))
      sub.stop()
    }
    stop = views.get(name)!(emit, args, failed)
    if (stopped) stop()
  }

  const runIntent = (m: ShellChannelMessage): Promise<ShellChannelMessage> => {
    const handler = intents.get(m.name!)!
    const def = entryOf('intents', m.name)!.data
    return handler(m.args)
      .then((r): ShellChannelMessage => {
        if ('error' in r) return fail(m.id, r.error, r.message ?? '')
        const data = prune(def ?? 'ShellIntentResult', r, o.schema) as Data
        return { v: 2, id: m.id, kind: 'answer', data }
      })
      .catch((e: unknown) => fail(m.id, 'conflict', e instanceof Error ? e.message : String(e)))
  }

  const remember = (id: string, answer: Promise<ShellChannelMessage>) => {
    const t = now()
    for (const [k, v] of answers) if (t - v.at > INTENT_MEMORY_MS || answers.size >= INTENT_MEMORY) answers.delete(k)
    answers.set(id, { at: t, answer })
  }

  const handle = (m: ShellChannelMessage) => {
    switch (m.kind) {
      case 'query':
      case 'subscribe': {
        const e = entryOf('views', m.name)
        if (!e || !views.has(m.name!)) return post(fail(m.id, 'invalid', `unknown view ${m.name ?? ''}`))
        const problem = e.args ? fits(e.args, m.args) : null
        if (problem) return post(fail(m.id, 'invalid', problem))
        if (m.kind === 'subscribe') {
          // The same id again is the shell sending its subscription again (it does on every `ready`,
          // which a page can say more than once): the subscription starts over, as on a new page.
          const again = subs.get(m.id)
          if (again) { subs.delete(m.id); again.stop() }
          if (subs.size >= MAX_SUBSCRIPTIONS) return post(fail(m.id, 'limit', `more than ${MAX_SUBSCRIPTIONS} subscriptions`))
        }
        return subscribe(m.id, m.name!, m.kind === 'query', m.args)
      }
      case 'unsubscribe': {
        const sub = subs.get(m.id)
        subs.delete(m.id)
        sub?.stop()
        return
      }
      case 'intent': {
        const seen = answers.get(m.id)
        if (seen && now() - seen.at <= INTENT_MEMORY_MS) return void seen.answer.then(post)
        const e = entryOf('intents', m.name)
        if (!e || !intents.has(m.name!)) return post(fail(m.id, 'invalid', `unknown intent ${m.name ?? ''}`))
        const problem = e.args ? fits(e.args, m.args) : null
        if (problem) return post(fail(m.id, 'invalid', problem))
        const answer = runIntent(m)
        remember(m.id, answer)
        return void answer.then(post)
      }
      case 'event': {
        const e = m.name !== undefined ? CHANNEL.events[m.name] : undefined
        // An event this web app does not know, or one only it sends, is ignored (D7).
        if (!e || e.from !== 'shell') return
        if (e.data && m.data !== undefined && validate(e.data, m.data)) return drop('invalid', `event ${m.name}`)
        for (const fn of listeners.get(m.name!) ?? []) fn(m.data)
        return
      }
      default:
        // A shell sends requests and events only.
        return drop('kind', `${m.kind} from the shell`)
    }
  }

  return {
    receive(json) {
      if (json.length > MAX_MESSAGE || new TextEncoder().encode(json).length > MAX_MESSAGE) return drop('size', `${json.length} characters`)
      let m: unknown
      try { m = JSON.parse(json) } catch { return drop('json', json.slice(0, 80)) }
      const problem = validate('ShellChannelMessage', m)
      if (problem) {
        // A request whose id can be read is answered (D4); anything else is dropped.
        const r = m as Partial<ShellChannelMessage> | null
        const id = r && typeof r === 'object' && typeof r.id === 'string' && r.id && r.id.length <= 100 ? r.id : null
        const request = r && typeof r === 'object' && ['query', 'subscribe', 'intent'].includes(r.kind as string)
        drop(r && typeof r === 'object' && r.v !== 2 ? 'version' : 'invalid', problem)
        if (id && request && r.v === 2) post(fail(id, 'invalid', problem))
        return
      }
      handle(m as ShellChannelMessage)
    },
    view(name, provider) { views.set(name, provider) },
    intent(name, handler) { intents.set(name, handler) },
    event(name, ...data) {
      const e = entryOf('events', name)
      if (!e || e.from !== 'page') return
      const payload = data[0] as Data | undefined
      const pruned = payload === undefined ? undefined : (prune(e.data!, payload, o.schema) as Data)
      const problem = fits(e.data, pruned)
      if (problem) return void console.error(`shell channel: event ${name}: ${problem}`)
      post({ v: 2, id: `e-${++eventId}`, kind: 'event', name, ...(pruned ? { data: pruned } : {}) })
    },
    on(name, fn) {
      const set = listeners.get(name) ?? new Set()
      set.add(fn)
      listeners.set(name, set)
      return () => void set.delete(fn)
    },
    close() {
      for (const s of subs.values()) s.stop()
      subs.clear()
    },
    get dropped() { return { ...dropped } },
    get subscriptions() { return subs.size },
  }
}

type Node = Record<string, unknown>
const refOf = (s: Node) => (typeof s.$ref === 'string' ? s.$ref.replace('#/$defs/', '') : null)

/**
 * `value` as a shell of contract version `schema` reads it (D9): a field whose definition, or
 * whose own `x-since`, is newer than `schema` is left out, and so is an array item of a newer
 * `oneOf` variant. Everything else is copied as it is.
 */
export function prune(def: string, value: unknown, schema: number): unknown {
  return pruneNode(DEFS[def], value, schema)
}

function pruneNode(s: Node | undefined, v: unknown, schema: number): unknown {
  if (!s || v === null || typeof v !== 'object') return v
  const ref = refOf(s)
  if (ref) return pruneNode(DEFS[ref], v, schema)
  if (Array.isArray(s.oneOf)) {
    const kind = (v as Node).kind
    for (const o of s.oneOf as Node[]) {
      const d = DEFS[refOf(o)!]
      if ((d.properties as Record<string, Node>).kind.const === kind) return pruneNode(d, v, schema)
    }
    return v
  }
  if (Array.isArray(v)) {
    const items = s.items as Node | undefined
    if (!items) return v
    return v.filter((x) => !tooNew(items, x, schema)).map((x) => pruneNode(items, x, schema))
  }
  const props = s.properties as Record<string, Node> | undefined
  if (!props) return v
  const out: Node = {}
  for (const [k, x] of Object.entries(v as Node)) {
    const p = props[k]
    if (p && tooNew(p, x, schema)) continue
    out[k] = p ? pruneNode(p, x, schema) : x
  }
  return out
}

function tooNew(s: Node, v: unknown, schema: number): boolean {
  if (typeof s['x-since'] === 'number' && s['x-since'] > schema) return true
  const ref = refOf(s)
  if (ref) {
    const d = DEFS[ref]
    if ((d['x-since'] as number) > schema) return true
    if (Array.isArray(d.oneOf) && v && typeof v === 'object') {
      const kind = (v as Node).kind
      const variant = (d.oneOf as Node[]).map((o) => DEFS[refOf(o)!]).find((x) => (x.properties as Record<string, Node>).kind.const === kind)
      return !!variant && (variant['x-since'] as number) > schema
    }
  }
  return false
}

/** The Android listener object (D4): `postMessage` to the shell, `onmessage` for its replies. */
interface AndroidChannelPort {
  postMessage(json: string): void
  onmessage: ((e: { data: string }) => void) | null
}

declare global {
  interface Window {
    opentodoShellChannel?: AndroidChannelPort
    webkit?: { messageHandlers?: { opentodoChannel?: { postMessage(json: string): void } } }
    /** What the iOS shell calls with each message (`callAsyncJavaScript`, D4). */
    __opentodoChannel?: { receive(json: string): void }
  }
}

let open: ShellChannel | null = null

/**
 * Opens the channel in a shell that lists `surfaces`, reports its `schema` and has a channel
 * port (D4); null elsewhere. Opened once per page.
 */
export function openShellChannel(shell: { capabilities: string[]; schema?: number } | null | undefined): ShellChannel | null {
  if (open) return open
  if (!shell || !shell.capabilities.includes('surfaces') || typeof shell.schema !== 'number' || !Number.isInteger(shell.schema)) return null
  const android = window.opentodoShellChannel
  const ios = window.webkit?.messageHandlers?.opentodoChannel
  const send = android ? (json: string) => android.postMessage(json) : ios ? (json: string) => ios.postMessage(json) : null
  if (!send) return null
  const channel = createShellChannel({ schema: shell.schema, send })
  if (android) android.onmessage = (e) => channel.receive(String(e.data))
  window.__opentodoChannel = { receive: (json) => channel.receive(String(json)) }
  open = channel
  setChannelState({ open: true, schema: shell.schema, dropped: {} })
  return channel
}

/** Forgets the open channel (sign-out ends it; tests start without one). */
export const resetShellChannel = resettable('shellChannel', () => {
  open?.close()
  open = null
  setChannelState({ open: false, schema: null, dropped: {} })
  if (typeof window !== 'undefined') delete window.__opentodoChannel
})
