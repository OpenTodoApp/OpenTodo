// The sidebar's Notes space (OpenSpec change notes-space, design D1; notes-atlas D3): under All notes,
// Today's note and Journal (drawn by the sidebar itself), the pinned notes in the favourites order,
// then Projects (collections): each project that holds notes, with how many, opening the list with its chip.
// A lazy chunk: the first load carries only the switch. Local data only, so it is
// right offline and follows pins and edits from other devices after sync.
import { type KeyboardEvent, useEffect, useMemo, useRef } from 'react'
import { moveFavourite, type Favourite } from '../../lib/favourites'
import { useProjects } from '../../lib/localData'
import { firstLineOf } from '../../lib/noteCapture'
import { useNoteRows } from '../../lib/noteRows'
import { t } from '../../lib/i18n'
import { hueFor, SidebarGroup, SidebarItem } from '../../ui'
import { act } from '../actionError'
import { NoteFavouriteMenu } from '../FavouritesGroup'
import { navigate, type Route } from '../router'
import { useFavourites } from '../useFavourites'
import { openCollection } from './noteCollections'

/** How many collections the space lists, the fullest first. */
export const SIDEBAR_COLLECTIONS = 8

// A note without a title goes by its first line (notes-stream D6).
const titleOf = (title: string | undefined, text?: string) => title?.trim() || firstLineOf(text ?? '') || t('Untitled note')

export function NotesSidebar({ route, collapsed }: { route: Route; collapsed: boolean }) {
  const favourites = useFavourites()
  const notes = useNoteRows()
  // A shelved note leaves the space, pinned or not (notes-shelve D2).
  const pinned = useMemo(() => {
    const shelved = new Set(notes.filter((n) => n.shelved_at).map((n) => n.id))
    return favourites.filter((f): f is Extract<Favourite, { kind: 'note' }> => f.kind === 'note' && !shelved.has(f.id))
  }, [favourites, notes])
  const projects = useProjects()
  const collections = useMemo(() => {
    const count = new Map<string, number>()
    for (const n of notes) if (!n.deleted_at && !n.shelved_at && n.project_id) count.set(n.project_id, (count.get(n.project_id) ?? 0) + 1)
    return projects.filter((p) => !p.deleted_at && !p.archived && count.has(p.id))
      .map((p) => ({ p, n: count.get(p.id) as number }))
      .sort((a, b) => b.n - a.n || a.p.name.localeCompare(b.p.name))
      .slice(0, SIDEBAR_COLLECTIONS)
  }, [notes, projects])
  const openId = route.view === 'notes' ? route.id : undefined
  // A moved row is drawn again in its new place: the keyboard focus stays on it.
  const refocus = useRef<string | null>(null)
  useEffect(() => {
    const id = refocus.current
    refocus.current = null
    if (id) document.querySelector<HTMLElement>(`[data-space-note="${CSS.escape(id)}"]`)?.focus()
  }, [pinned])
  const onPinnedKey = (e: KeyboardEvent<HTMLButtonElement>, id: string) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    e.preventDefault()
    e.stopPropagation()
    refocus.current = id
    act(moveFavourite('note', id, e.key === 'ArrowUp' ? -1 : 1))
  }
  const textOf = useMemo(() => new Map(notes.map((n) => [n.id, n.description ?? ''])), [notes])
  const row = (id: string, title: string | undefined, onKeyDown?: (e: KeyboardEvent<HTMLButtonElement>) => void) => (
    <SidebarItem data-space-note={id} label={titleOf(title, textOf.get(id))} icon="notebook-pen" active={openId === id} collapsed={collapsed}
      onClick={() => navigate({ view: 'notes', id })} onKeyDown={onKeyDown} />
  )
  return (
    <div data-sidebar-notes>
      {pinned.length > 0 && (
        <SidebarGroup title={t('Pinned')} collapsed={collapsed} testId="sidebar-notes-pinned">
          {pinned.map((f) => (
            <div key={f.id} data-menu-row className="group flex items-center rounded-control">
              {row(f.id, f.item.title, (e) => onPinnedKey(e, f.id))}
              {!collapsed && <NoteFavouriteMenu id={f.id} name={titleOf(f.item.title, textOf.get(f.id))} favourites={pinned} className="hover-reveal" />}
            </div>
          ))}
        </SidebarGroup>
      )}
      {collections.length > 0 && (
        <SidebarGroup title={t('Projects')} collapsed={collapsed} testId="sidebar-notes-collections">
          {collections.map(({ p, n }) => (
            <SidebarItem key={p.id} data-space-collection={p.id} label={p.name} count={n} collapsed={collapsed}
              leading={<span aria-hidden className="h-2.5 w-2.5 rounded-full bg-hue-solid" data-hue={hueFor(p.color)} />}
              onClick={() => openCollection(p.id, p.name)} />
          ))}
        </SidebarGroup>
      )}
    </div>
  )
}
