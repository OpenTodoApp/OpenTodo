// What an internal link in rendered Markdown reads as (OpenSpec change note-links,
// D2, D4), from the device's rows. Imported only by the lazy link chip.
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { t } from './i18n'
import type { LinkKind } from './noteLinkGrammar'
import { peopleEnabled } from './peoplePrefs'
import type { Project, Task } from './types'
import { USER_PREFS_ID } from './userPrefs'

/**
 * What a link to a task, note, project or person reads as (note-links D2, D4): its title
 * and whether it is done, or null when it is missing or deleted, and a person while
 * People is off (people-in-notes D2).
 */
export function useRefTarget(kind: LinkKind, id: string): { title: string; done: boolean; habit: boolean; priority?: number } | null | undefined {
  return useLiveQuery(async () => {
    if (kind === 'person') {
      let p = peopleEnabled(await db.userPrefs.get(USER_PREFS_ID)) ? await db.people.get(id) : undefined
      // One merged into another reads as who they are now (people-merge D3).
      if (p?.deleted_at) p = await db.people.filter((x) => !x.deleted_at && !!x.merged_ids?.includes(id)).first()
      return p?.name && !p.deleted_at && !p._e2ee?.raw?.name ? { title: p.name, done: false, habit: false } : null
    }
    const r = (await db[`${kind}s` as 'tasks'].get(id)) as (Task & Project) | undefined
    return r && !r.deleted_at ? { title: r.name ?? (r.title.trim() || t('Untitled note')), done: !!(r.completed_at || r.archived), habit: kind === 'task' && !!r.habit, priority: kind === 'task' ? r.priority : undefined } : null
  }, [kind, id])
}

