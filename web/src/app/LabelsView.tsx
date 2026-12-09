// Labels: the overview (`g l`), the sidebar rows, the label menu and the edit panel
// (OpenSpec change labels-and-menus, group 5). Every write goes through lib/labels,
// so it works offline and converges like any other edit.
import { keysOf } from '../lib/shortcuts'
import { type FormEvent, type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from 'react'
import { useLabels, useProjects } from '../lib/localData'
import { beginDrag } from '../lib/dnd'
import {
  LabelExistsError, createLabel, duplicateLabelIds, labelKey, labelUsage,
  moveLabelTo, reorderLabel, updateLabel,
} from '../lib/labels'
import { deleteLabelUndoable, mergeLabelsUndoable } from '../lib/undoActions'
import { withUndoToast } from './undoable'
import { useOpenTasks } from '../lib/liveTasks'
import { labelCounts, patchLabelCounts } from '../lib/sidebarCounts'
import { Derived } from '../lib/taskDelta'
import type { Label } from '../lib/types'
import { Badge, Button, DESKTOP_HEADER_QUERY, IconButton, useMediaQuery, PageBody, PageHeader, ReadAs, ActionMenu, useConfirm, type ActionGroup, type ActionItem, type ConfirmSpec, Kbd } from '../ui'
import { Icon, Tooltip } from '../ui'
import { EmptyState } from '../ui'
import { hueFor } from '../ui'
import { useRowMenuShortcut } from './menus/useRowMenuShortcut'
import { navigate, type Route } from './router'
import { t } from '../lib/i18n'
import { act } from './actionError'
import { taskDrop } from './taskDrop'
import { favouriteEdges, moveFavourite, setFavourite } from '../lib/favourites'
import { useFavourites, useIsFavourite } from './useFavourites'
import { NamePrompt } from './NamePrompt'
import { SidebarAppearance } from './sidebarAppearanceLazy'
import { pinItem } from './menus/pinItem'
import { appearanceItem, moveItems, objectMenu, renameItem } from './menus/objectMenu'
import { printItems } from './menus/printItem'
import { messageOf } from '../lib/errorText'
import { composing } from '../lib/composeKey'


/** Labels in sidebar order with per-label open counts (same project filter as the views). */
export function useLabelData() {
  const labels = useLabels()
  // Same rule as TaskListView: tasks of archived projects and of trashed projects are
  // hidden. The tasks come from the shared snapshot (large-list-performance D2).
  const projects = useProjects()
  const openTasks = useOpenTasks()
  // Worked out from the rows each write changed (incremental-list-updates D2).
  const archived = useMemo(() => new Set(projects.filter((p) => p.archived).map((p) => p.id)), [projects])
  const countsOf = useRef(new Derived<Map<string, number>, [ReadonlySet<string>]>(labelCounts, patchLabelCounts)).current
  const counts = countsOf.get(openTasks, archived)
  return { labels, counts, duplicates: duplicateLabelIds(labels) }
}

/** Inline "new label" form shared by the sidebar and the overview. */
export function NewLabelForm({ onDone, appearance = false, className = '' }: { onDone: () => void; appearance?: boolean; className?: string }) {
  const [name, setName] = useState('')
  const [color, setColor] = useState<string>()
  const [choosingColor, setChoosingColor] = useState(false)
  const [error, setError] = useState<{ message: string; id?: string } | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return onDone()
    try {
      const id = await createLabel({ name, color })
      setName('')
      onDone()
      navigate({ view: 'label', id })
    } catch (err) {
      setError(err instanceof LabelExistsError ? { message: err.message, id: err.existing.id } : { message: messageOf(err) })
    }
  }
  return (
    <form onSubmit={(e) => void submit(e)} className={className}>
      <div className={appearance ? 'flex items-center gap-1' : undefined} onKeyDown={(e) => !composing(e) && e.key === 'Escape' && !e.defaultPrevented && onDone()}>
        {appearance && <SidebarAppearance color={color} onColor={setColor} onOpenChange={setChoosingColor} />}
        <input className="ui-input min-w-0 flex-1" autoFocus placeholder={t('Label name')} aria-label={t('New label name')} value={name}
          onChange={(e) => { setName(e.target.value); setError(null) }}
          onBlur={(e) => { if (!name && !choosingColor && !e.currentTarget.form?.contains(e.relatedTarget)) onDone() }} />
      </div>
      {error && (
        <p className="mt-1 text-meta text-danger">
          {error.message}{error.id && <>. <button type="button" className="underline" onMouseDown={(e) => e.preventDefault()} onClick={() => navigate({ view: 'label', id: error.id! })}>{t('Open it')}</button></>}
        </p>
      )}
    </form>
  )
}

/** The confirmation for merging `source` into `target`, naming both and the tasks that change. */
export function mergeConfirm(source: Label, target: Label): ConfirmSpec {
  return {
    title: t('Merge “{source}” into “{target}”?', { source: source.name, target: target.name }),
    body: async () => {
      const n = await labelUsage(source.id)
      return t('{n, plural, one {# task carrying “{source}” will carry “{target}” instead, and “{source}” is deleted on all your devices.} other {# tasks carrying “{source}” will carry “{target}” instead, and “{source}” is deleted on all your devices.}}', { n, source: source.name, target: target.name })
    },
    confirmLabel: t('Merge'),
    onConfirm: async () => {
      await withUndoToast(mergeLabelsUndoable(source.id, target.id, target.name))
      navigate({ view: 'label', id: target.id })
    },
  }
}

/** The delete confirmation, with the number of tasks that lose the label. */
export function deleteConfirm(label: Label): ConfirmSpec {
  return {
    title: t('Delete label “{name}”?', { name: label.name }),
    body: async () => {
      const n = await labelUsage(label.id)
      return n ? t('{n, plural, one {It is removed from # task. The tasks themselves stay.} other {It is removed from # tasks. The tasks themselves stay.}}', { n }) : t('No task carries it.')
    },
    confirmLabel: t('Delete label'),
    onConfirm: () => withUndoToast(deleteLabelUndoable(label.id)),
  }
}

/** What the duplicate badge means and what to do about it: the badge's tooltip, and the Merge into item's line where a tap reads it. */
const duplicateNote = () => t('Another label has this name. Merge them from the menu or the banner on the labels page.')

/**
 * The label menu as data (labels-and-menus 5.1). `pin` adds the checkable "Pin to sidebar"
 * (sidebar-favourites D3); `edges` replaces the label order for Move up and Move down when
 * the menu is opened from the Favourites group.
 */
export function labelMenuGroups(label: Label, labels: Label[], a: { rename: () => void; move: (to: -1 | 1) => unknown; pin?: { checked: boolean; toggle: () => unknown }; duplicate?: boolean; /** The page's own items (Print…), before Delete. */ more?: ActionItem[]; /** The keys the row the menu belongs to answers (F2 on a label's row, Alt+↑/↓ there and in Favourites). */ keys?: { rename?: boolean; move?: boolean } }, edges?: { first: boolean; last: boolean }): ActionGroup[] {
  const i = labels.findIndex((l) => l.id === label.id)
  const others = labels.filter((l) => l.id !== label.id)
  const first = edges ? edges.first : i <= 0
  const last = edges ? edges.last : i < 0 || i === labels.length - 1
  // Merging asks first and names its impact, but it is not a deletion: the normal colour.
  const merge: ActionItem[] = others.length ? [{ kind: 'picker', id: 'merge', label: t('Merge into'), icon: 'merge', description: a.duplicate ? duplicateNote() : undefined, picker: {
    title: t('Merge into'), placeholder: t('Find a label…'), source: others, getKey: (l: Label) => l.id, getLabel: (l: Label) => l.name,
    rankContext: 'label-merge', renderLeading: (l: Label) => <span data-hue={hueFor(l.color)} className="inline-block h-2.5 w-2.5 rounded-full bg-hue-solid" />,
    onPick: (target: Label) => mergeConfirm(label, target),
  } }] : []
  return objectMenu({
    // A label always has a colour and has no icon (menus-one-order).
    head: [renameItem(a.rename, { key: a.keys?.rename }), appearanceItem({ colour: { value: label.color, pick: (hex) => { if (hex) act(updateLabel(label.id, { color: hex })) } } }), ...(a.pin ? [pinItem(a.pin.checked, a.pin.toggle)] : [])],
    moves: moveItems(a.move, { first, last }, { keys: a.keys?.move }),
    groups: [{ items: a.more ?? [] }],
    end: [...merge, { kind: 'confirm', id: 'delete', label: t('Delete label'), icon: 'trash-2', tone: 'danger', confirm: deleteConfirm(label) }],
  })
}

/** Where a dragged label would land relative to a row. */
export type LabelDrop = { id: string; zone: 'before' | 'after' } | null

/** The drop for a pointer at `y` over a row spanning [top, top + height]: the halves place before / after. */
export function labelDropAt(id: string, y: number, top: number, height: number): LabelDrop {
  return { id, zone: height > 0 && y - top < height / 2 ? 'before' : 'after' }
}

/** Nudges the nearest scrollable ancestor while dragging near its top or bottom edge. */
function autoScroll(row: Element | null, y: number) {
  let el = row?.parentElement ?? null
  while (el && !(el.scrollHeight > el.clientHeight && /(auto|scroll)/.test(getComputedStyle(el).overflowY))) el = el.parentElement
  if (!el) return
  const r = el.getBoundingClientRect()
  if (y < r.top + 32) el.scrollBy(0, -12)
  else if (y > r.bottom - 32) el.scrollBy(0, 12)
}

/** Pointer drag of label rows (labels-and-menus 5.4), handle-only, via moveLabelTo. */
export function useLabelDrag() {
  const [drop, setDrop] = useState<LabelDrop>(null)
  function start(e: ReactPointerEvent, label: Label) {
    let current: LabelDrop = null
    beginDrag(e, {
      label: label.name,
      onMove: (target, _x, y) => {
        const id = target?.startsWith('label:') ? target.slice('label:'.length) : null
        const row = id ? document.querySelector(`[data-label-row="${CSS.escape(id)}"]`) : null
        autoScroll(row, y)
        const next = id && id !== label.id && row ? labelDropAt(id, y, row.getBoundingClientRect().top, row.getBoundingClientRect().height) : null
        if (next?.id !== current?.id || next?.zone !== current?.zone) { current = next; setDrop(next) }
      },
      onDrop: () => {
        if (current) act(moveLabelTo(label.id, current.zone === 'before' ? { before: current.id } : { after: current.id }))
      },
      onEnd: () => { current = null; setDrop(null) },
    })
  }
  return { drop, start }
}

export function LabelRow({ label, labels, count, duplicate, route, drop, onDragStart, findActive = false, quiet = false, swap = false, onOpen }: {
  label: Label
  labels: Label[]
  count?: number
  duplicate: boolean
  route: Route
  drop?: LabelDrop
  onDragStart?: (e: ReactPointerEvent, label: Label) => void
  onOpen?: () => void
  /** The active match of the sidebar's find field (sidebar-groups). */
  findActive?: boolean
  /** The sidebar's row: the count is in the accessible name only (quiet-sidebar D2); the overview shows it. */
  quiet?: boolean
  /** Every sidebar count on (sidebar-polish D2): the count at rest, the menu in its place on hover or focus. */
  swap?: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(label.name)
  const [error, setError] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [announce, setAnnounce] = useState('')
  const row = useRef<HTMLDivElement>(null)
  const refocus = useRef(false)
  const active = route.view === 'label' && route.id === label.id
  const index = labels.findIndex((l) => l.id === label.id)

  // After a keyboard move the row re-renders in its new place: keep focus on it and announce where it went.
  useEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    row.current?.querySelector<HTMLButtonElement>('[data-label-open]')?.focus()
    setAnnounce(t('{name} moved to position {n} of {count}', { name: label.name, n: index + 1, count: labels.length }))
  }, [index, labels.length, label.name])

  async function save() {
    setEditing(false)
    const n = name.trim()
    if (!n || n === label.name) return setName(label.name)
    try {
      await updateLabel(label.id, { name: n })
    } catch (err) {
      setName(label.name)
      setError(messageOf(err))
    }
  }
  const startRename = () => { setName(label.name); setEditing(true) }
  const move = (to: -1 | 1 | 'top' | 'bottom') => { refocus.current = true; act(reorderLabel(label.id, to)) }
  const onKeyDown = useRowMenuShortcut({ openMenu: () => setMenuOpen(true), rename: startRename, move })
  const pinned = useIsFavourite('label', label.id)
  const groups = labelMenuGroups(label, labels, { rename: startRename, move, pin: { checked: pinned, toggle: () => setFavourite('label', label.id, !pinned) }, duplicate, keys: { rename: true, move: true } })

  return (
    <div ref={row} data-label-row={label.id} data-menu-row data-drop-target={`label:${label.id}`} data-task-drop={taskDrop.label(label.id)} data-active={active || undefined} data-find-active={findActive || undefined}
      className={`group relative rounded-control ${swap ? 'ui-swap-row ' : ''}data-drop-active:ring-2 data-drop-active:ring-accent ${active ? 'bg-selected-row' : 'hover:bg-hover'}${findActive ? ' ring-2 ring-focus' : ''}`}>
      {drop?.id === label.id && <span aria-hidden="true" className={`pointer-events-none absolute inset-x-1 h-0.5 rounded-control bg-accent ${drop.zone === 'before' ? '-top-px' : '-bottom-px'}`} />}
      <div className="flex items-center gap-1 pe-1">
        {onDragStart && (
          <Tooltip label={t('Move {name}', { name: label.name })} shortcut="Alt+Up / Alt+Down">
            <span data-drag-id="label" className="hover-reveal flex cursor-grab touch-none items-center ps-1 text-faint pointer-coarse:hidden" aria-hidden="true"
              onPointerDown={(e) => onDragStart(e, label)} data-label-handle>
              <Icon name="grip-vertical" size="xs" />
            </span>
          </Tooltip>
        )}
        {editing ? (
          <input className="ui-input my-0.5 ms-1 py-0.5" autoFocus aria-label={t('Label name')} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => void save()}
            onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Enter') void save(); if (e.key === 'Escape') { e.stopPropagation(); setName(label.name); setEditing(false) } }} />
        ) : (
          <button data-label-open onClick={onOpen ?? (() => navigate({ view: 'label', id: label.id }))} onDoubleClick={startRename} onKeyDown={onKeyDown}
            className={`flex min-w-0 flex-1 items-center gap-2 px-1.5 py-1.5 text-start text-body ${active ? 'font-medium text-strong' : 'text-muted'}`}>
            <span data-hue={hueFor(label.color)} className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-hue-solid" />
            <span className="flex-1 truncate">{label.name}</span>
            {duplicate && <Badge hue="yellow" title={duplicateNote()}>{t('duplicate')}</Badge>}
            {count && quiet ? <span className="sr-only" data-open-count={count}>{`, ${t('{n, plural, one {# open task} other {# open tasks}}', { n: count })}`}</span> : null}
            {count && !quiet ? <span className={`text-meta text-faint${swap ? ' ui-swap-count' : ''}`} data-open-count={count}><ReadAs label={t('{n, plural, one {# open task} other {# open tasks}}', { n: count })}>{count}</ReadAs></span> : null}
            {swap && !count ? <span className="ui-swap-count" aria-hidden="true" /> : null}
          </button>
        )}
        <ActionMenu label={t('Menu for label {name}', { name: label.name })} title={label.name} groups={groups} open={menuOpen} onOpenChange={setMenuOpen}
          triggerClassName={`${swap ? 'ui-swap-menu' : 'hover-reveal'} touch-target rounded-control px-1.5 py-0.5 text-faint hover:bg-sunken dark:hover:bg-raised`} />
      </div>
      {error && <p className="px-2 pb-1 text-meta text-danger">{error}</p>}
      <span role="status" aria-live="polite" className="sr-only">{announce}</span>
    </div>
  )
}

/**
 * A label's menu outside its row (sidebar-favourites): the label view header and the
 * Favourites group. Rename asks in a dialog;
 * from the Favourites group (`within`) Move up and Move down reorder the favourites.
 */
export function LabelMenu({ label, within, className = '', extra = [] }: { label: Label; within?: 'favourites'; className?: string; extra?: ActionGroup[] }) {
  const labels = useLabels()
  const favourites = useFavourites()
  const pinned = useIsFavourite('label', label.id)
  const [renaming, setRenaming] = useState(false)
  const inFavourites = within === 'favourites'
  const groups = labelMenuGroups(label, labels, {
    rename: () => setRenaming(true),
    move: (d) => (inFavourites ? moveFavourite('label', label.id, d) : reorderLabel(label.id, d)),
    pin: { checked: pinned, toggle: () => setFavourite('label', label.id, !pinned) },
    more: inFavourites ? [] : printItems(),
    keys: { move: inFavourites },
  }, inFavourites ? favouriteEdges(favourites, 'label', label.id) : undefined)
  return (
    <span className="inline-flex">
      {inFavourites ? (
        <ActionMenu label={t('Menu for label {name}', { name: label.name })} title={label.name} groups={groups}
          triggerClassName={`touch-target rounded-control px-1.5 py-0.5 text-faint hover:bg-sunken dark:hover:bg-raised ${className}`} />
      ) : (
        // The page header's menu (app-shell "Page template"), styled like the project header's.
        <ActionMenu label={t('Label menu')} title={label.name} groups={[...extra, ...groups]} trigger={<Icon name="ellipsis" size="md" />}
          triggerClassName="ui-btn ui-btn--ghost ui-btn--sm touch-target px-2 py-1.5" />
      )}
      {renaming && (
        <NamePrompt title={t('Rename label')} label={t('Label name')} initial={label.name} onCancel={() => setRenaming(false)}
          onSubmit={async (name) => { await updateLabel(label.id, { name }); setRenaming(false) }} />
      )}
    </span>
  )
}

/** The first pair of labels sharing a name, for the duplicate banner. */
export function duplicatePair(labels: Label[]): [Label, Label] | null {
  const seen = new Map<string, Label>()
  for (const l of labels) {
    const k = labelKey(l.name)
    const other = seen.get(k)
    if (other) return [other, l]
    seen.set(k, l)
  }
  return null
}

/** The `g l` overview (labels-and-menus 5.3): a list you manage. */
export function LabelsView({ route }: { route: Route }) {
  const { labels, counts, duplicates } = useLabelData()
  const [adding, setAdding] = useState(false)
  const [swapped, setSwapped] = useState(false)
  const confirm = useConfirm()
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const { drop, start } = useLabelDrag()
  const pair = useMemo(() => duplicatePair(labels), [labels])
  const [source, target] = pair ? (swapped ? [pair[1], pair[0]] : pair) : [null, null]
  return (
    <PageBody width="list">
      {/* A phone has one add in its bar, never a button row under the title (header-diet). */}
      <PageHeader title={t('Labels')} meta={labels.length} help="labels" barActions={!desktop}
        actions={desktop ? <Button variant="primary" size="sm" icon="plus" onClick={() => setAdding(true)}>{t('New label')}</Button>
          : <IconButton icon="plus" size="sm" label={t('New label')} className="touch-target" onClick={() => setAdding(true)} />} />
      {adding && <NewLabelForm onDone={() => setAdding(false)} className="mb-3 max-w-xs" />}
      {source && target && (
        <div role="note" className="mb-3 flex flex-wrap items-center gap-2 rounded-control bg-warning-soft px-3 py-2 text-meta text-on-warning-soft" data-testid="duplicate-banner">
          <span className="flex-1">
            {t('{size} labels share a name. Merge “{name}” into “{name2}”?', { size: duplicates.size, name: source.name, name2: target.name })}
          </span>
          <Button variant="ghost" size="sm" className="text-meta" onClick={() => setSwapped((v) => !v)} aria-label={t('Swap which label is kept')}>{t('Swap')}</Button>
          <Button size="sm" icon="merge" className="text-meta" onClick={() => confirm.ask(mergeConfirm(source, target))}> {t('Merge…')}</Button>
        </div>
      )}
      <div className="space-y-0.5">
        {labels.map((l) => <LabelRow key={l.id} label={l} labels={labels} count={counts.get(l.id)} duplicate={duplicates.has(l.id)} route={route} drop={drop} onDragStart={start} />)}
      </div>
      {labels.length === 0 && !adding && (
        <EmptyState icon="tag" title={t('No labels yet')} body={<>{t.rich('Labels group tasks across projects. Add one to a selected task with {kbd}, or create one here.', { kbd: <Kbd hint k={keysOf('list.labels')} /> })}</>}
          control={<Button variant="primary" size="sm" icon="plus" className="text-meta" onClick={() => setAdding(true)}> {t('New label')}</Button>} />
      )}
      {confirm.element}
    </PageBody>
  )
}
