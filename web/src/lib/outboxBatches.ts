// Upload batches (OpenSpec change sync-batch-groups). The server places a new
// item from the request that first carries it and checks some fields of one
// item together, so every queued op of one entity travels in one request, and
// an entity the server reads as a parent goes no later than its children.
import type { OutboxOp } from './db'

/** A batch closes once it holds this many ops. */
export const BATCH = 500
/** The server's limit per request (MaxOpsPerRequest in internal/sync/ops.go). */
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
/** An op's size on the wire, roughly: its value plus the fixed fields. */
const sizeOf = (o: OutboxOp) => 200 + o.field.length + (JSON.stringify(o.value)?.length ?? 4)

/**
 * The outbox (in `local` order) as the requests to send, in order: each holds
 * whole entities, its ops in outbox order, about BATCH ops or MAX_BYTES and
 * never more than MAX_OPS. An entity with more than MAX_OPS queued ops is sent
 * alone over several requests: its plain fields (project_id, series_id,
 * author_id …) in the first, its families' members after.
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
    if (g.length > MAX_OPS) {
      flush()
      const ordered = [...g.filter((o) => !inFamily(o)), ...g.filter(inFamily)]
      for (let i = 0; i < ordered.length; i += MAX_OPS) batches.push(ordered.slice(i, i + MAX_OPS).sort(byLocal))
      return
    }
    const size = g.reduce((n, o) => n + sizeOf(o), 0)
    if (cur.length >= BATCH || cur.length + g.length > MAX_OPS || (cur.length > 0 && bytes + size > MAX_BYTES)) flush()
    cur.push(...g)
    bytes += size
  }
  for (const k of groups.keys()) place(k)
  flush()
  return batches
}
