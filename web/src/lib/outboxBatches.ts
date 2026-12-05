// Upload batches (OpenSpec change sync-batch-groups). The server places a new
// item from the request that first carries it and checks some fields of one
// item together, so every queued op of one entity travels in one request, and
// an entity the server reads as a parent goes no later than its children.
import type { OutboxOp } from './db'

/** A batch closes once it holds this many ops. */
export const BATCH = 500
/** The server's limit per request (MaxOpsPerRequest in internal/sync/limits.go). */
export const MAX_OPS = 1000
/**
 * A batch also closes once its ops come to about this many bytes: half the
 * server's 4 MB body limit (MaxJSONBody in internal/httpapi/httpx/json.go),
 * leaving room for the request's envelope and for encryption.
 */
export const MAX_BYTES = 2 * 1024 * 1024

/**
 * The parents the server looks up when it creates an entity: a comment's task,
 * an attachment's task, comment or note, a time entry's task, a tally's series.
 */
const PARENTS: Record<string, Record<string, string>> = {
  comment: { task_id: 'task' },
  attachment: { task_id: 'task', comment_id: 'comment', note_id: 'note' },
  time_entry: { task_id: 'task' },
  habit_tally: { series_id: 'task' },
}

/** Field families (internal/sync/families.go): one op per member, never checked together with others. */
const FAMILIES = ['fields.', 'appends.', 'reactions.']

const keyOf = (entity: string, id: string) => `${entity}\u0000${id}`
const byLocal = (a: OutboxOp, b: OutboxOp) => (a.local ?? 0) - (b.local ?? 0)
const inFamily = (o: OutboxOp) => FAMILIES.some((p) => o.field.startsWith(p))
/** UTF-8 bytes of a string, as it goes on the wire. */
function utf8Length(s: string): number {
  let n = 0
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c < 0x80) n += 1
    else if (c < 0x800) n += 2
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      n += 4 // a surrogate pair: one code point of four bytes
      i++
    } else n += 3
  }
  return n
}
/**
 * An op's size on the wire, at most: the fixed fields, and its value as UTF-8
 * JSON grown by a third and 100 bytes, as an encrypted value is (base64 and its envelope).
 */
const sizeOf = (o: OutboxOp) => 200 + o.field.length + Math.ceil((utf8Length(JSON.stringify(o.value) ?? 'null') * 4) / 3) + 100

/**
 * The outbox (in `local` order) as the requests to send, in order: each holds
 * whole entities, its ops in outbox order, about BATCH ops or MAX_BYTES and
 * never more than MAX_OPS. An entity with more than MAX_OPS queued ops or
 * MAX_BYTES is sent alone over several requests within both limits: its plain
 * fields (project_id, series_id, author_id …) in the first, its families'
 * members after.
 */
export function planBatches(outbox: OutboxOp[]): OutboxOp[][] {
  const groups = new Map<string, OutboxOp[]>()
  for (const o of outbox) {
    const k = keyOf(o.entity, o.entityId)
    const g = groups.get(k)
    if (g) g.push(o)
    else groups.set(k, [o])
  }
  const batches: OutboxOp[][] = []
  const placed = new Set<string>()
  let cur: OutboxOp[] = []
  let bytes = 0
  const flush = () => {
    if (cur.length > 0) batches.push(cur.sort(byLocal))
    cur = []
    bytes = 0
  }
  const place = (k: string) => {
    if (placed.has(k)) return
    placed.add(k)
    const g = groups.get(k) as OutboxOp[]
    const parents = PARENTS[g[0].entity]
    if (parents) {
      for (const o of g) {
        const parent = parents[o.field]
        if (parent && typeof o.value === 'string' && groups.has(keyOf(parent, o.value))) place(keyOf(parent, o.value))
      }
    }
    const size = g.reduce((n, o) => n + sizeOf(o), 0)
    if (g.length > MAX_OPS || size > MAX_BYTES) {
      flush()
      for (const o of [...g.filter((o) => !inFamily(o)), ...g.filter(inFamily)]) {
        const n = sizeOf(o)
        if (cur.length >= MAX_OPS || (cur.length > 0 && bytes + n > MAX_BYTES)) flush()
        cur.push(o)
        bytes += n
      }
      flush()
      return
    }
    if (cur.length >= BATCH || cur.length + g.length > MAX_OPS || (cur.length > 0 && bytes + size > MAX_BYTES)) flush()
    cur.push(...g)
    bytes += size
  }
  for (const k of groups.keys()) place(k)
  flush()
  return batches
}
