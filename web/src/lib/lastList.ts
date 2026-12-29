// The last list this device showed (OpenSpec change start-view-last-used): what the
// "Last used" start view reopens. Device state in `meta`, never an op.
import { db, getMeta, setMeta } from './db'
import { currentWorkspaceId, workspaceOfEntity } from './workspaces'

export const LAST_LIST_KEY = 'lastList'

/**
 * The pages a "Last used" start reopens: lists of tasks and the overviews of lists.
 * Anything else (a task page, Settings, a new view's query, Help, a ritual) is not
 * remembered, so the list under it stays the last one. A dated page reopens on today.
 */
const PLAIN_LISTS = [
  'inbox', 'today', 'upcoming', 'someday', 'anytime', 'completed', 'assigned', 'waiting',
  'projects', 'labels', 'views', 'day', 'week', 'month', 'quarter', 'plan',
] as const

/** The lists folded into others (fewer-destinations): a remembered one reopens its replacement. */
const FOLDED: Readonly<Record<string, (typeof PLAIN_LISTS)[number]>> = { next: 'anytime', loop: 'today', year: 'month' }
const ENTITY_LISTS = ['project', 'label', 'view'] as const

export type LastList = { view: (typeof PLAIN_LISTS)[number] } | { view: (typeof ENTITY_LISTS)[number]; id: string }

const isPlain = (v: unknown): v is (typeof PLAIN_LISTS)[number] => (PLAIN_LISTS as readonly unknown[]).includes(v)
const isEntity = (v: unknown): v is (typeof ENTITY_LISTS)[number] => (ENTITY_LISTS as readonly unknown[]).includes(v)

/** The list a route shows, or null when it is not one. */
export function listOf(route: { view: string; id?: unknown }): LastList | null {
  if (isPlain(route.view)) return { view: route.view }
  if (typeof route.view === 'string' && Object.hasOwn(FOLDED, route.view)) return { view: FOLDED[route.view] }
  if (isEntity(route.view) && typeof route.id === 'string' && route.id) return { view: route.view, id: route.id }
  return null
}

/** Remember `route` as the device's last list; a page that is not a list leaves the last one. One small write, no reads. */
export async function rememberList(route: { view: string; id?: unknown }): Promise<void> {
  const list = listOf(route)
  if (list) await setMeta(LAST_LIST_KEY, list)
}

/**
 * The device's last list, or null when there is none or it is gone: a project
 * deleted, archived or no longer shared, a label or view deleted, or an entity
 * that belongs to another workspace than the current one. Read once, at launch.
 */
export async function lastList(): Promise<LastList | null> {
  const saved = await getMeta<unknown>(LAST_LIST_KEY, null)
  const list = saved && typeof saved === 'object' ? listOf(saved as { view: string; id?: unknown }) : null
  return list && openableList(list)
}

/** `list` when it can open now: its entity is live and in the current workspace (also a project start view). */
export async function openableList(list: LastList): Promise<LastList | null> {
  if (!('id' in list)) return list
  const row = list.view === 'project' ? await db.projects.get(list.id) : list.view === 'label' ? await db.labels.get(list.id) : await db.views.get(list.id)
  if (!row || row.deleted_at || ('archived' in row && row.archived)) return null
  const [home, ws] = await Promise.all([workspaceOfEntity(list.view, list.id), currentWorkspaceId()])
  return home && home !== ws ? null : list
}
