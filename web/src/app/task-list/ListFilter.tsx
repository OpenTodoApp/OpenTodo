// A list's Filter menu (OpenSpec change quick-filters, design D1–D7): one compact
// ActionMenu anchored to the header's Filter button (a sheet below 640 px). The quick
// filters the person shows, in their order, then Custom… (the view's query filter in
// the same panel) and Edit quick filters… (show, hide and order them, synced), then
// Clear filter while one is on. The active filters show as chips beside it. In the
// phone bar the menu has no button of its own: the overflow's items open it.
import { Suspense, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { DURATION_FILTERS, type DurationFilter } from '../../lib/filters'
import { lazy } from '../../lib/lazy'
import { t } from '../../lib/i18n'
import { useUserPrefsRow } from '../../lib/localData'
import { moveQuickFilter, quickFilterLayout, quickQueries, saveQuickFilters, saveQuickQueries, writeQuickFilters, type QuickFilterEntry, type QuickQuery } from '../../lib/quickFilters'
import type { FilterContext } from '../../lib/filter'
import { ActionMenu, Icon, IconButton, type ActionGroup } from '../../ui'
import { act } from '../actionError'
import { FilterQueryChip, type QueryFilter } from '../calendar/queryFilter'

const QueryFilterForm = lazy(() => import('../calendar/QueryFilterForm'))
const QuickQueryForm = lazy(() => import('./QuickQueryForm'))

const OPEN_EVENT = 'opentodo:list-filter'
type Start = 'custom' | 'edit'

/** Opens the phone bar's Filter menu (it has no button), at a step: an overflow item (phone-bar-overflow). */
export function requestListFilter(start: Start | null = null): void {
  // After the menu that asked has closed and given focus back to its button.
  setTimeout(() => window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: start })), 0)
}

/** The quick filters the person shows, in their order (quick-filters D5). */
export function useShownQuickFilters(): typeof DURATION_FILTERS[number][] {
  const raw = useUserPrefsRow()?.quick_filters
  return quickFilterLayout(raw).filter((e) => e.shown).map((e) => DURATION_FILTERS.find((f) => f.kind === e.kind)!)
}

const labelOf = (kind: DurationFilter) => DURATION_FILTERS.find((f) => f.kind === kind)!.label

export function ListFilter({ duration, onDuration, query, phone = false, inMenu = phone }: {
  duration: DurationFilter | null
  onDuration: (kind: DurationFilter | null) => void
  /** The view's query filter (Custom…). */
  query: QueryFilter | null
  /** In the phone bar: compact chips, and the menu opens from the overflow (requestListFilter). */
  phone?: boolean
  /** No button of its own: the page's overflow item opens it (requestListFilter); a project's header (header-diet). */
  inMenu?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [start, setStart] = useState<Start | null>(null)
  const anchor = useRef<HTMLElement | null>(null)
  const shown = useShownQuickFilters()
  const named = quickQueries(useUserPrefsRow()?.quick_queries)
  useEffect(() => {
    if (!inMenu) return
    // Placed at, and gives focus back to, what has focus then: the overflow's button.
    const show = (e: Event) => {
      const at = document.activeElement
      // Without one (focus lost on the way), the phone bar's menu button.
      anchor.current = at instanceof HTMLElement && at !== document.body ? at : document.querySelector<HTMLElement>('[data-phone-header] button[aria-haspopup="menu"]')
      setStart((e as CustomEvent<Start | null>).detail)
      setOpen(true)
    }
    window.addEventListener(OPEN_EVENT, show)
    return () => window.removeEventListener(OPEN_EVENT, show)
  }, [inMenu])
  const openAt = (step: Start | null) => {
    if (inMenu) { requestListFilter(step); return }
    setStart(step)
    setOpen(true)
  }
  const active = !!duration || !!query?.query
  const groups: ActionGroup[] = [
    { items: [
      ...shown.map((f) => ({ kind: 'check' as const, id: `duration-${f.kind}`, label: f.label, checked: duration === f.kind, onSelect: () => onDuration(duration === f.kind ? null : f.kind) })),
      // Named queries (quick-filter-queries): each sets the view's query filter, as Custom… does.
      ...(query ? named.map((q, i) => ({ kind: 'check' as const, id: `query-${i}`, label: q.name, checked: query.query === q.query, onSelect: () => query.setQuery(query.query === q.query ? '' : q.query) })) : []),
    ] },
    { items: [
      ...(query ? [{ kind: 'step' as const, id: 'custom', label: t('Custom'), icon: 'filter' as const, checked: !!query.query && !named.some((q) => q.query === query.query), step: { title: t('Custom'), render: (done: () => void) => (
        <Suspense fallback={null}><QueryFilterForm compact query={query.query} ctx={query.ctx} onApply={query.setQuery} onDone={done} /></Suspense>
      ) } }] : []),
      ...(query ? [{ kind: 'step' as const, id: 'add-query', label: t('Add filter'), icon: 'plus' as const, step: { title: t('Add filter'), render: (done: () => void) => (
        <Suspense fallback={null}><QuickQueryForm ctx={query.ctx} onSave={(q) => { act(saveQuickQueries([...named, q])); query.setQuery(q.query); done() }} /></Suspense>
      ) } }] : []),
      { kind: 'step' as const, id: 'edit', label: t('Edit quick filters'), icon: 'pencil' as const, step: { title: t('Edit quick filters'), render: () => <QuickFiltersEditor ctx={query?.ctx ?? null} /> } },
    ] },
    ...(active ? [{ items: [{ kind: 'action' as const, id: 'clear', label: t('Clear filter'), icon: 'x' as const, onSelect: () => { onDuration(null); query?.setQuery('') } }] }] : []),
  ]
  const current = DURATION_FILTERS.find((f) => f.kind === duration)
  return (
    <span className="flex items-center gap-1" data-duration-filter={phone ? undefined : ''}>
      {query?.query && <FilterQueryChip query={query.query} onOpen={() => openAt('custom')} onClear={() => query.setQuery('')} />}
      {current && (phone ? <PhoneDurationChip label={current.label} onClear={() => onDuration(null)} /> : <DurationChip label={current.label} onClear={() => onDuration(null)} />)}
      <ActionMenu label={t('Filter')} groups={groups} width="sm:w-56" open={open} startPicker={start} anchor={inMenu ? anchor : undefined} headless={inMenu}
        onOpenChange={(v) => { setOpen(v); if (!v) setStart(null) }}
        trigger={<Icon name="filter" />}
        triggerClassName={`ui-btn ui-btn--ghost ui-btn--sm touch-target px-2 py-1 ${active ? 'text-accent' : ''}`}
        triggerProps={{ 'data-filter-menu': '' }} />
    </span>
  )
}

/** Edit quick filters… (quick-filters D6): a checkbox and Move up and Move down per quick filter, each change saved at once; then the named queries, each with Edit and Remove. */
function QuickFiltersEditor({ ctx }: { ctx: FilterContext | null }) {
  const row = useUserPrefsRow()
  const raw = row?.quick_filters ?? ''
  // Edits build on the last one at once, before the stored row reads back. The values this editor
  // wrote come back as `raw` one by one, late: only a value it did not write (another device's) replaces them.
  const [entries, setEntries] = useState(() => quickFilterLayout(raw))
  const current = useRef(entries)
  const written = useRef(new Set<string>())
  useEffect(() => {
    if (written.current.has(raw)) return
    current.current = quickFilterLayout(raw)
    setEntries(current.current)
  }, [raw])
  const list = useRef<HTMLUListElement>(null)
  const save = (next: QuickFilterEntry[]) => {
    current.current = next
    setEntries(next)
    written.current.add(writeQuickFilters(next, raw))
    act(saveQuickFilters(row, next))
  }
  const move = (kind: DurationFilter, delta: -1 | 1) => {
    const index = current.current.findIndex((e) => e.kind === kind)
    save(moveQuickFilter(current.current, index, delta))
    // Focus stays on the moved row: on the same button, or on its checkbox once that button is disabled at an end.
    requestAnimationFrame(() => {
      const button = list.current?.querySelector<HTMLButtonElement>(`[data-quick-filter-move="${kind}"][data-delta="${delta}"]`)
      ;(button && !button.disabled ? button : list.current?.querySelector<HTMLElement>(`[data-quick-filter-shown="${kind}"]`))?.focus()
    })
  }
  // Alt+↑ and Alt+↓ anywhere on a row move it.
  const keys = (kind: DurationFilter) => (e: KeyboardEvent<HTMLLIElement>) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    e.preventDefault()
    move(kind, e.key === 'ArrowUp' ? -1 : 1)
  }
  return (
    <>
    <ul ref={list} className="px-1 pb-1" data-quick-filters-edit>
      {entries.map((e, i) => (
        <li key={e.kind} className="flex items-center gap-0.5" onKeyDown={keys(e.kind)}>
          <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-control px-1.5 text-body hover:bg-hover sm:min-h-8">
            <input type="checkbox" className="h-4 w-4 shrink-0 accent-(--ot-accent)" autoFocus={i === 0} checked={e.shown} data-quick-filter-shown={e.kind}
              onChange={(ev) => save(current.current.map((x) => (x.kind === e.kind ? { ...x, shown: ev.target.checked } : x)))} />
            <span className="min-w-0 truncate">{labelOf(e.kind)}</span>
          </label>
          <IconButton icon="arrow-up" size="sm" label={t('Move {name} up', { name: labelOf(e.kind) })} disabled={i === 0} aria-keyshortcuts="Alt+ArrowUp"
            onClick={() => move(e.kind, -1)} data-quick-filter-move={e.kind} data-delta="-1" />
          <IconButton icon="arrow-down" size="sm" label={t('Move {name} down', { name: labelOf(e.kind) })} disabled={i === entries.length - 1} aria-keyshortcuts="Alt+ArrowDown"
            onClick={() => move(e.kind, 1)} data-quick-filter-move={e.kind} data-delta="1" />
        </li>
      ))}
    </ul>
    {ctx && <QuickQueriesEditor ctx={ctx} />}
    </>
  )
}

/** The named queries in Edit quick filters… (quick-filter-queries): Edit swaps a row for the form, Remove deletes it; each change saved at once. */
function QuickQueriesEditor({ ctx }: { ctx: FilterContext }) {
  const raw = useUserPrefsRow()?.quick_queries ?? ''
  // Edits build on the last one at once, as in the quick filters above: the rows follow
  // this editor's own writes before they read back, and another device's value replaces them.
  const [list, setList] = useState(() => quickQueries(raw))
  const current = useRef(list)
  const written = useRef(new Set<string>())
  useEffect(() => {
    if (written.current.has(raw)) return
    current.current = quickQueries(raw)
    setList(current.current)
  }, [raw])
  const [editing, setEditing] = useState<number | null>(null)
  if (!list.length) return null
  const save = (next: QuickQuery[]) => {
    current.current = next
    setList(next)
    written.current.add(next.length ? JSON.stringify(next) : '')
    act(saveQuickQueries(next))
  }
  return (
    <ul className="border-t border-default px-1 pt-1 pb-1" data-quick-queries-edit>
      {list.map((q, i) => editing === i ? (
        <li key={i}>
          <Suspense fallback={null}>
            <QuickQueryForm initial={q} ctx={ctx} onCancel={() => setEditing(null)}
              onSave={(edit) => { save(current.current.map((x, j) => (j === i ? { ...x, ...edit } : x))); setEditing(null) }} />
          </Suspense>
        </li>
      ) : (
        <li key={i} className="flex min-h-11 items-center gap-0.5 sm:min-h-8" data-quick-query={q.name}>
          <span className="min-w-0 flex-1 truncate px-1.5 text-body" title={q.query}>{q.name}</span>
          <IconButton icon="pencil" size="sm" label={t('Edit {title}', { title: q.name })} onClick={() => setEditing(i)} data-quick-query-edit={i} />
          <IconButton icon="trash-2" size="sm" label={t('Remove {name}', { name: q.name })} onClick={() => save(current.current.filter((_, j) => j !== i))} data-quick-query-remove={i} />
        </li>
      ))}
    </ul>
  )
}

/** The active duration filter as one chip with its clear control. */
function DurationChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-accent bg-accent-soft py-0.5 ps-2.5 pe-1 text-meta font-medium text-on-accent-soft" data-duration-active>
      {label}
      <button type="button" className="touch-target flex h-5 w-5 items-center justify-center rounded-full hover:bg-accent/10" aria-label={t('Clear filter')} onClick={onClear} data-clear-duration>
        <Icon name="x" size="xs" />
      </button>
    </span>
  )
}

/**
 * The chip in the phone bar (phone-bar-overflow): the filter icon stands for the name,
 * which the menu shows checked, and the whole chip clears the filter, so it takes the
 * room of one control and the title keeps the rest.
 */
function PhoneDurationChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="flex" data-duration-active>
      <span className="sr-only">{label}</span>
      <button type="button" className="touch-target flex items-center justify-center rounded-full" aria-label={t('Clear filter')} onClick={onClear} data-clear-duration>
        <span className="flex items-center gap-1 rounded-full border border-accent bg-accent-soft px-2 py-1 text-on-accent-soft">
          <Icon name="filter" size="xs" /><Icon name="x" size="xs" />
        </span>
      </button>
    </span>
  )
}
