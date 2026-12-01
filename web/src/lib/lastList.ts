// The last list this device showed, per workspace (OpenSpec change start-view-last-used):
// what the "Last used" start view reopens. Device state in `meta`, never an op.
import { db, getMeta, setMeta } from './db'
import { resettable } from './moduleState'
import { currentWorkspaceId, workspaceOfEntity } from './workspaces'

export const LAST_LIST_KEY = 'lastList'

/**
 * The pages a "Last used" start reopens: lists of tasks and the overviews of lists.
 * Anything else (a task page, Settings, a new view's query, Help, a ritual) is not
 * remembered, so the list under it stays the last one. A dated page reopens on today.
 */
const PLAIN_LISTS = [
  'inbox', 'today', 'upcoming', 'someday', 'anytime', 'completed', 'assigned', 'next', 'waiting', 'loop',
  'projects', 'labels', 'views', 'day', 'week', 'month', 'quarter', 'plan', 'year',
] as const
const ENTITY_LISTS = ['project', 'label', 'view'] as const

export type LastList = { view: (typeof PLAIN_LISTS)[number] } | { view: (typeof ENTITY_LISTS)[number]; id: string }

const isPlain = (v: unknown): v is (typeof PLAIN_LISTS)[number] => (PLAIN_LISTS as readonly unknown[]).includes(v)
const isEntity = (v: unknown): v is (typeof ENTITY_LISTS)[number] => (ENTITY_LISTS as readonly unknown[]).includes(v)

/** The list a route shows, or null when it is not one. */
export function listOf(route: { view: string; id?: unknown }): LastList | null {
  if (isPlain(route.view)) return { view: route.view }
  if (isEntity(route.view) && typeof route.id === 'string' && route.id) return { view: route.view, id: route.id }
  return null
}

type Stored = Record<string, LastList>

// Writes run one after another, and after the launch's own read (holdLastList).
let queue: Promise<unknown> = Promise.resolve()
resettable('lastList', () => { queue = Promise.resolve() })
function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn)
  queue = run.catch(() => undefined)
  return run
}

/** @internal Resolves once every write asked for so far is done (tests). */
export function lastListSettled(): Promise<unknown> {
  return queue
}

/** Hold every later write until `p` settles: the launch reads the last list before the root it opens on is remembered. */
export function holdLastList(p: Promise<unknown>): void {
  queue = queue.then(() => p).catch(() => undefined)
}

/** Remember `route` as the current workspace's last list (an entity's own workspace for a project, label or view). */
export function rememberList(route: { view: string; id?: unknown }): Promise<void> {
  const list = listOf(route)
  if (!list) return Promise.resolve()
  return enqueue(async () => {
    const ws = ('id' in list ? await workspaceOfEntity(list.view, list.id) : null) ?? (await currentWorkspaceId())
    const all = await getMeta<Stored | null>(LAST_LIST_KEY, null)
    const was = all?.[ws]
    if (was && was.view === list.view && ('id' in was ? was.id : '') === ('id' in list ? list.id : '')) return
    await setMeta(LAST_LIST_KEY, { ...(all ?? {}), [ws]: list })
  })
}

/**
 * The current workspace's last list, or null when there is none or it is gone: a
 * project deleted, archived or no longer shared, a label or view deleted, or an
 * entity that now belongs to another workspace.
 */
export async function lastList(): Promise<LastList | null> {
  const [ws, all] = await Promise.all([currentWorkspaceId(), getMeta<Stored | null>(LAST_LIST_KEY, null)])
  const saved = all?.[ws]
  const list = saved && typeof saved === 'object' ? listOf(saved) : null
  if (!list || !('id' in list)) return list
  const row = list.view === 'project' ? await db.projects.get(list.id) : list.view === 'label' ? await db.labels.get(list.id) : await db.views.get(list.id)
  if (!row || row.deleted_at || ('archived' in row && row.archived)) return null
  const home = await workspaceOfEntity(list.view, list.id)
  return home && home !== ws ? null : list
}
