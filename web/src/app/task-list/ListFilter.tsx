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
import { moveQuickFilter, quickFilterLayout, saveQuickFilters, type QuickFilterEntry } from '../../lib/quickFilters'
import { ActionMenu, Icon, MoveHandle, type ActionGroup } from '../../ui'
import { act } from '../actionError'
import { FilterQueryChip, type QueryFilter } from '../calendar/queryFilter'

const QueryFilterForm = lazy(() => import('../calendar/QueryFilterForm'))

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

export function ListFilter({ duration, onDuration, query, phone = false }: {
  duration: DurationFilter | null
  onDuration: (kind: DurationFilter | null) => void
  /** The view's query filter (Custom…). */
  query: QueryFilter | null
  /** In the phone bar: compact chips, and the menu opens from the overflow (requestListFilter). */
  phone?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [start, setStart] = useState<Start | null>(null)
  const anchor = useRef<HTMLElement | null>(null)
  const shown = useShownQuickFilters()
  useEffect(() => {
    if (!phone) return
    // Placed at, and gives focus back to, what has focus then: the overflow's button.
    const show = (e: Event) => {
      const at = document.activeElement
      anchor.current = at instanceof HTMLElement && at !== document.body ? at : null
      setStart((e as CustomEvent<Start | null>).detail)
      setOpen(true)
    }
    window.addEventListener(OPEN_EVENT, show)
    return () => window.removeEventListener(OPEN_EVENT, show)
  }, [phone])
  const openAt = (step: Start | null) => {
    if (phone) { requestListFilter(step); return }
    setStart(step)
    setOpen(true)
  }
  const active = !!duration || !!query?.query
  const groups: ActionGroup[] = [
    { items: shown.map((f) => ({ kind: 'check' as const, id: `duration-${f.kind}`, label: f.label, checked: duration === f.kind, onSelect: () => onDuration(duration === f.kind ? null : f.kind) })) },
    { items: [
      ...(query ? [{ kind: 'step' as const, id: 'custom', label: t('Custom'), icon: 'filter' as const, step: { title: t('Custom'), render: (done: () => void) => (
        <Suspense fallback={null}><QueryFilterForm compact query={query.query} ctx={query.ctx} onApply={query.setQuery} onDone={done} /></Suspense>
      ) } }] : []),
      { kind: 'step' as const, id: 'edit', label: t('Edit quick filters'), icon: 'pencil' as const, step: { title: t('Edit quick filters'), render: () => <QuickFiltersEditor /> } },
    ] },
    ...(active ? [{ items: [{ kind: 'action' as const, id: 'clear', label: t('Clear filter'), icon: 'x' as const, onSelect: () => { onDuration(null); query?.setQuery('') } }] }] : []),
  ]
  const current = DURATION_FILTERS.find((f) => f.kind === duration)
  return (
    <span className="flex items-center gap-1" data-duration-filter={phone ? undefined : ''}>
      {query?.query && <FilterQueryChip query={query.query} onOpen={() => openAt('custom')} onClear={() => query.setQuery('')} />}
      {current && (phone ? <PhoneDurationChip label={current.label} onClear={() => onDuration(null)} /> : <DurationChip label={current.label} onClear={() => onDuration(null)} />)}
      <ActionMenu label={t('Filter')} groups={groups} open={open} startPicker={start} anchor={phone ? anchor : undefined} headless={phone}
        onOpenChange={(v) => { setOpen(v); if (!v) setStart(null) }}
        trigger={<Icon name="filter" />}
        triggerClassName={`ui-btn ui-btn--ghost ui-btn--sm touch-target px-2 py-1 ${active ? 'text-accent' : ''}`}
        triggerProps={{ 'data-filter-menu': '' }} />
    </span>
  )
}

/** Edit quick filters… (quick-filters D6): a checkbox and a move handle per quick filter, each change saved at once. */
function QuickFiltersEditor() {
  const row = useUserPrefsRow()
  const raw = row?.quick_filters
  // Edits build on the last one at once, before the stored row reads back; a change from another device replaces them.
  const [entries, setEntries] = useState(() => quickFilterLayout(raw))
  useEffect(() => { setEntries(quickFilterLayout(raw)) }, [raw])
  const list = useRef<HTMLUListElement>(null)
  const save = (next: QuickFilterEntry[]) => {
    setEntries(next)
    act(saveQuickFilters(row, next))
  }
  const move = (index: number, delta: -1 | 1) => {
    const kind = entries[index].kind
    save(moveQuickFilter(entries, index, delta))
    // The handle keeps focus as its row moves.
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-quick-filter-move="${kind}"]`)?.focus())
  }
  const keys = (index: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    e.preventDefault()
    move(index, e.key === 'ArrowUp' ? -1 : 1)
  }
  return (
    <ul ref={list} className="px-1 pb-1" data-quick-filters-edit>
      {entries.map((e, i) => (
        <li key={e.kind} className="flex items-center gap-1">
          <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-control px-1.5 text-body hover:bg-hover sm:min-h-8">
            <input type="checkbox" className="h-4 w-4 shrink-0 accent-(--ot-accent)" autoFocus={i === 0} checked={e.shown} data-quick-filter-shown={e.kind}
              onChange={(ev) => save(entries.map((x) => (x.kind === e.kind ? { ...x, shown: ev.target.checked } : x)))} />
            <span className="min-w-0 truncate">{labelOf(e.kind)}</span>
          </label>
          <MoveHandle label={t('Move {name} (Alt+Up or Alt+Down)', { name: labelOf(e.kind) })} first={i === 0} last={i === entries.length - 1}
            onMove={(delta) => move(i, delta)} onKeyDown={keys(i)} data-quick-filter-move={e.kind} />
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
