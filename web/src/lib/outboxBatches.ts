// Upload batches (OpenSpec change sync-batch-groups). The server places a new
// child of a project (task, section, field, note, rule) from the request that
// first carries it, so every queued op of one entity travels in one request,
// and a child never goes before its project.
import type { OutboxOp } from './db'

/** A batch closes once it holds this many ops. */
export const BATCH = 500
/** The server's limit per request (MaxOpsPerRequest in internal/sync/ops.go). */
export const MAX_OPS = 1000

const PROJECT_CHILDREN = new Set(['task', 'section', 'field', 'note', 'rule'])

const keyOf = (entity: string, id: string) => `${entity}\u0000${id}`
const byLocal = (a: OutboxOp, b: OutboxOp) => (a.local ?? 0) - (b.local ?? 0)
const placing = (o: OutboxOp) => o.field === 'project_id'

/**
 * The outbox (in `local` order) as the requests to send, in order: each holds
 * whole entities in outbox order, about BATCH ops and never more than MAX_OPS.
 * An entity with more than MAX_OPS queued ops is sent alone over several
 * requests, its project_id in the first.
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
  const flush = () => {
    if (cur.length > 0) batches.push(cur.sort(byLocal))
    cur = []
  }
  const place = (k: string) => {
    if (placed.has(k)) return
    placed.add(k)
    const g = groups.get(k) as OutboxOp[]
    if (PROJECT_CHILDREN.has(g[0].entity)) {
      for (const o of g) if (placing(o) && typeof o.value === 'string' && groups.has(keyOf('project', o.value))) place(keyOf('project', o.value))
    }
    if (g.length > MAX_OPS) {
      flush()
      const ordered = [...g.filter(placing), ...g.filter((o) => !placing(o))]
      for (let i = 0; i < ordered.length; i += MAX_OPS) batches.push(ordered.slice(i, i + MAX_OPS).sort(byLocal))
      return
    }
    if (cur.length >= BATCH || cur.length + g.length > MAX_OPS) flush()
    cur.push(...g)
  }
  for (const k of groups.keys()) place(k)
  flush()
  return batches
}
