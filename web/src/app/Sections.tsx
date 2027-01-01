// Section headings, per-section quick add and "Add section" (OpenSpec `board-view`).
// Shared by the grouped list and the board columns. Every write goes through
// lib/sections, so all of it works offline and converges like any other edit.
import { Button, CatalogueIcon, DESKTOP_HEADER_QUERY, hueFor, Icon, IconButton, isCatalogueIcon, ListGroupHeader, useMediaQuery, ActionMenu, useConfirm, type ActionGroup, type ActionItem, type ConfirmSpec } from '../ui'
import { sectionFlowItem } from './menus/flowMenu'
import { useMethodMode } from '../lib/method/mode'
import { useMembershipMap, useProjects } from '../lib/localData'
import { scopeOf } from '../lib/sharing'
import { appearanceItem, moveItems, objectMenu, renameItem } from './menus/objectMenu'
import { useRowMenuShortcut } from './menus/useRowMenuShortcut'
import { type FormEvent, type KeyboardEvent, type MouseEventHandler, useEffect, useRef, useState } from 'react'
import { preferredPlacement } from '../lib/userPrefs'
import { selectTask } from './signals'
import { setPanelTaskId } from './panel'
import { addTasksUndoable } from '../lib/pasteTasks'
import { showBulkToast } from './bulk/toastStore'
import { createSection, renameSection, reorderSection, setSectionStyle } from '../lib/sections'
import { archiveSectionUndoable, deleteSectionUndoable, sectionToProjectUndoable, sectionToTaskUndoable } from '../lib/undoActions'
import { withUndoToast } from './undoable'
import type { Label, Membership, Project, Section } from '../lib/types'
import { QuickAdd, type QuickAddInput } from './QuickAdd'
import { t } from '../lib/i18n'
import { act } from './actionError'
import { addManyToList, createUnlessReused } from './reuseAdd'
import { isReusable } from '../lib/reusable'
import { composing } from '../lib/composeKey'
import { takeSectionRequest, useSectionRequest } from '../lib/surfaceRequests'

/** A project a section can move to (move-section-to-project), with its parents' names. */
export interface SectionTarget { id: string; name: string; path: string[] }

/**
 * Where a section of `projectId` can move: the other live, unarchived projects, each
 * with its parent path, when the section's project and the target are both the user's
 * own; a section of a shared project moves nowhere (one sharing scope).
 */
export function sectionTargets(projectId: string, projects: readonly Project[], memberships: Map<string, Membership>): SectionTarget[] {
  if (!projectId || scopeOf(projectId, memberships) !== 'personal') return []
  const live = projects.filter((p) => !p.deleted_at && !p.archived)
  const byId = new Map(live.map((p) => [p.id, p]))
  const pathOf = (p: Project): string[] => {
    const out: string[] = []
    const seen = new Set<string>()
    for (let cur = p.parent_id ? byId.get(p.parent_id) : undefined; cur && !seen.has(cur.id); cur = cur.parent_id ? byId.get(cur.parent_id) : undefined) {
      seen.add(cur.id)
      out.unshift(cur.name)
    }
    return out
  }
  return live.filter((p) => p.id !== projectId && scopeOf(p.id, memberships) === 'personal').map((p) => ({ id: p.id, name: p.name, path: pathOf(p) }))
}

/** The section menu as data (labels-and-menus 3.1), in the one order of every object menu (menus-one-order). */
export function sectionMenuGroups(title: string, o: { first: boolean; last: boolean; layout: 'list' | 'board'; count: number; /** The heading's menu: F2 and Alt+↑/↓ act on it, so the items show them. */ keys?: boolean },
  a: { rename: () => void; move: (delta: -1 | 1) => unknown; remove: () => unknown; section?: Section; flow?: ActionItem | null; /** "Turn into task", offered while the section has no open task (section-to-task). */ toTask?: () => unknown;
    /** "Move to project" (move-section-to-project): the projects it can go to, and the move. */ moveTo?: { targets: SectionTarget[]; pick: (target: SectionTarget) => unknown }
    /** "Archive section", or "Unarchive" on an archived one (archive-sections D1). */ archive?: (archived: boolean) => unknown }): ActionGroup[] {
  const section = a.section
  // Colour and icon (icons-and-section-style) in one step; a section may have no colour.
  const appearance = section ? [appearanceItem({
    colour: { value: section.color, none: true, pick: (color) => act(setSectionStyle(section.id, { color })) },
    icon: { value: section.icon, pick: (icon) => act(setSectionStyle(section.id, { icon })) },
  })] : []
  return objectMenu({
    head: [renameItem(a.rename, { key: o.keys }), ...appearance],
    moves: moveItems(a.move, o, { board: o.layout === 'board', keys: o.keys }),
    groups: [
      ...(a.moveTo?.targets.length ? [{ items: [{ kind: 'picker' as const, id: 'move-project', label: t('Move to project'), icon: 'folder-input' as const, picker: {
        title: t('Move to project'), placeholder: t('Find a project…'), emptyText: t('No project matches.'),
        source: a.moveTo.targets, getKey: (x: SectionTarget) => x.id, getLabel: (x: SectionTarget) => x.name, getPath: (x: SectionTarget) => x.path,
        rankContext: 'section-move', onPick: (x: SectionTarget) => { void a.moveTo?.pick(x) },
      } }] }] : []),
      ...(a.flow ? [{ items: [a.flow] }] : []),
      ...(a.toTask && !o.count && section?.name.trim() ? [{ items: [{ kind: 'action' as const, id: 'to-task', label: t('Turn into task'), icon: 'arrow-right' as const, onSelect: a.toTask }] }] : []),
      ...(a.archive && section ? [{ items: [section.archived_at
        ? { kind: 'action' as const, id: 'unarchive', label: t('Unarchive'), icon: 'rotate-ccw' as const, onSelect: () => a.archive!(false) }
        : { kind: 'action' as const, id: 'archive', label: t('Archive section'), icon: 'archive' as const, onSelect: () => a.archive!(true) }] }] : []),
    ],
    end: [{ kind: 'confirm', id: 'delete', label: t('Delete section'), icon: 'trash-2', tone: 'danger', ...(o.keys ? { shortcut: 'Delete' } : {}), confirm: sectionDeleteConfirm(title, o.count, section, a.remove) }],
  })
}

/** "Delete section…"'s confirmation: from the menu, and from Delete on the focused heading (section-delete-key). */
export function sectionDeleteConfirm(title: string, count: number, section: Section | undefined, remove: () => unknown): ConfirmSpec {
  return {
    title: t('Delete section “{name}”?', { name: title }),
    body: !count ? t('It has no open tasks.')
      // An Inbox section's tasks stay in the Inbox (inbox-sections D2).
      : section && !section.project_id ? t('{n, plural, one {Its open task moves to “No section” in the Inbox.} other {Its # open tasks move to “No section” in the Inbox.}}', { n: count })
        : t('{n, plural, one {Its open task moves to “No section” in this project.} other {Its # open tasks move to “No section” in this project.}}', { n: count }),
    confirmLabel: t('Delete section'),
    onConfirm: remove,
  }
}

/**
 * Before a section's title (sections-and-boards "Section colour and icon"): its icon,
 * in its colour when it has one; else a dot of its colour; else nothing.
 */
export function SectionMark({ section }: { section: Pick<Section, 'color' | 'icon'> }) {
  const hue = section.color ? hueFor(section.color) : undefined
  const dot = hue ? <span data-hue={hue} className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-hue-solid" data-section-mark="dot" /> : null
  if (section.icon && isCatalogueIcon(section.icon)) {
    return (
      <span data-hue={hue} className={`inline-flex shrink-0 items-center ${hue ? 'text-hue' : ''}`} data-section-mark="icon">
        <CatalogueIcon name={section.icon} fallback={dot} />
      </span>
    )
  }
  return dot
}

export function SectionHeader({ section, name: heading, count, layout, editable, first, last, collapsed, onToggleCollapse, onAdd, completed = 0, revealed = false, onReveal, onFold }: {
  /** null: the "No section" heading. */
  section: Section | null
  /** A column that is not a section names itself (the board's Completed column). */
  name?: string
  count: number
  layout: 'list' | 'board'
  /** Editors and above (project-sharing roles); viewers get no menu or quick add. */
  editable: boolean
  first: boolean
  last: boolean
  collapsed?: boolean
  onToggleCollapse?: () => void
  onAdd?: MouseEventHandler<HTMLButtonElement>
  /** Completed tasks under the section; with no open task the header reads "n completed" and offers to show them. */
  completed?: number
  revealed?: boolean
  onReveal?: () => void
  /** On a board: "Fold column" in the column menu, for every role and "No section" too (board-polish D2). */
  onFold?: () => void
}) {
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(section?.name ?? '')
  const title = heading ?? (section ? section.name || t('Untitled section') : t('No section'))
  const hue = section?.color ? hueFor(section.color) : undefined

  async function commit() {
    setRenaming(false)
    if (section && name.trim() && name.trim() !== section.name) await renameSection(section.id, name)
    else setName(section?.name ?? '')
  }
  const [menuOpen, setMenuOpen] = useState(false)
  const startRename = () => { if (section) { setName(section.name); setRenaming(true) } }
  // "Flow…" (project-flow-modes D7): for whoever may rename the section.
  const mode = useMethodMode()
  const projects = useProjects()
  const project = projects.find((p) => p.id === section?.project_id)
  const memberships = useMembershipMap()
  const fold: ActionGroup[] = onFold ? [{ items: [{ kind: 'action', id: 'fold', label: t('Fold column'), icon: 'panel-left-close', shortcut: 'z', onSelect: onFold }] }] : []
  const groups = [...fold, ...(section && editable ? sectionMenuGroups(title, { first, last, layout, count, keys: true }, {
    section,
    // An Inbox section has no project to follow, so no flow (inbox-sections D2).
    flow: section.project_id ? sectionFlowItem(section, project, { mode, canEdit: editable }) : null,
    rename: startRename,
    move: (d) => reorderSection(section.id, d),
    remove: () => withUndoToast(deleteSectionUndoable(section.id)),
    toTask: () => withUndoToast(sectionToTaskUndoable(section.id)),
    // An Inbox section has no project list to leave: not offered there.
    archive: section.project_id ? (on) => withUndoToast(archiveSectionUndoable(section.id, on)) : undefined,
    moveTo: { targets: sectionTargets(section.project_id, projects, memberships), pick: (x) => withUndoToast(sectionToProjectUndoable(section.id, x.id, x.name)) },
  }) : [])]
  // A native list's section menu (native-list-menus D2): this heading's menu, over the list.
  const asked = useSectionRequest()
  useEffect(() => {
    if (asked?.what !== 'menu' || !section || asked.section !== section.id || groups.length === 0) return
    takeSectionRequest()
    setMenuOpen(true)
  }, [asked, section, groups.length])
  const confirm = useConfirm()
  const onRowKey = useRowMenuShortcut({
    openMenu: () => setMenuOpen(true),
    rename: startRename,
    move: (to) => { if (section && (to === -1 || to === 1)) act(reorderSection(section.id, to)) },
    // Delete asks as the menu's Delete section… does (section-delete-key).
    remove: () => { if (section) confirm.ask(sectionDeleteConfirm(title, count, section, () => withUndoToast(deleteSectionUndoable(section.id)))) },
  })

  const titleNode = renaming && section ? (
    <input className="ui-input max-w-xs py-0.5 text-body font-semibold" autoFocus aria-label={t('Section name')} value={name}
      onChange={(e) => setName(e.target.value)} onBlur={() => void commit()}
      onKeyDown={(e) => {
        if (composing(e)) return
        if (e.key === 'Enter') void commit()
        if (e.key === 'Escape') { e.stopPropagation(); setName(section.name); setRenaming(false) }
      }} />
  ) : section && (section.icon || section.color) ? (
    <span className="inline-flex min-w-0 items-center gap-1.5"><SectionMark section={section} /><span className="truncate">{title}</span></span>
  ) : title

  // One group header for every list (task-list-presentation "Group headers"); a
  // section with only completed tasks keeps its header with "n completed" and Show.
  // A coloured section tints its header, in the list and on the board (section-tint).
  return (
    <div data-section-heading={section?.id ?? ''} onKeyDown={editable && section && !renaming ? onRowKey : undefined}>
      <ListGroupHeader title={titleNode} count={count} bar={layout === 'board' ? false : undefined} kind={section ? 'named' : 'generated'}
        hue={hue}
        collapsed={collapsed} onToggle={onToggleCollapse}
        note={count === 0 && completed > 0 ? (
          <span className="flex items-center gap-1">
            {t('{completed} completed', { completed })}
            <button type="button" className={`rounded-chip px-1.5 py-0.5 text-meta ${hue ? 'text-default' : 'text-accent'} hover:bg-sunken dark:hover:bg-raised`} aria-expanded={revealed} onClick={onReveal} data-reveal-completed>
              {revealed ? t('Hide') : t('Show')}
            </button>
          </span>
        ) : undefined}
        actions={((editable && (onAdd || section)) || groups.length > 0) ? (
          <>
            {editable && onAdd && (
              <IconButton icon="plus" size="sm" label={t('Add a task to {title}', { title })} onClick={onAdd} />
            )}
            {groups.length > 0 && (
              <ActionMenu label={t('Section menu for {title}', { title })} title={title} groups={groups} width="sm:w-60" open={menuOpen} onOpenChange={setMenuOpen}
                triggerClassName="ui-btn ui-btn--ghost ui-btn--sm touch-target px-1.5 py-0.5 text-meta" />
            )}
          </>
        ) : undefined} />
      {confirm.element}
    </div>
  )
}

export function SectionQuickAdd({ project, sectionId, sectionName, projects, labels, onClose }: {
  /** null: a section of the Inbox (inbox-sections D2). */
  project: Project | null
  sectionId: string | null
  sectionName: string
  projects: Project[]
  labels: Label[]
  onClose: () => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const add = async ({ project_id, ...rest }: QuickAddInput, open: boolean) => {
    // A #project typed in the line wins; the section only applies inside this project.
    const target = project_id ?? project?.id ?? null
    // Top or bottom of the section or column (add-position D3).
    const placement = await preferredPlacement()
    // A reusable list reopens or points at an item it has (reusable-lists D3).
    const id = await createUnlessReused({ ...rest, placement, project_id: target, section_id: rest.section_id ?? (target === (project?.id ?? null) ? sectionId : null) })
    if (!id) return
    // Ctrl/⌘+Enter (#3138): the new task in the side panel.
    if (open) { setPanelTaskId(id); return }
    // Out of sight in a long section or column: say where it went (add-position D5).
    const list = root.current?.closest<HTMLElement>('[data-list-page]')
    // Loaded with the first add: not needed on first load (web/bundle-budget.json).
    if (target === (project?.id ?? null) && list) void import('./task-list/announceAdded').then((m) => m.announceIfOutOfSight(id, { list: sectionName, placement, root: list, select: (x) => selectTask.request(x) })).catch(() => {}) // offline before it was cached: no announcement
  }
  // A pasted list (paste-to-tasks D3): every line in this section unless it names a #project; one batch, one Undo.
  const onAddMany = async (inputs: QuickAddInput[]) => {
    const placement = await preferredPlacement()
    await addManyToList(inputs.map(({ project_id, ...rest }) => {
      const target = project_id ?? project?.id ?? null
      return { ...rest, project_id: target, section_id: rest.section_id ?? (target === (project?.id ?? null) ? sectionId : null) }
    }), async (fresh) => {
      const added = await addTasksUndoable(fresh, { placement })
      showBulkToast(added.label, added.undoId)
    })
  }
  // On a phone the field's one line holds the short hint; the field is still named after the section (phone-row-controls D3).
  const wide = useMediaQuery(DESKTOP_HEADER_QUERY)
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose()
  }
  return (
    <div ref={root} className="px-1 py-1" onKeyDown={onKeyDown} onBlur={(e) => {
      // Focus moving into the paste offer (an overlay) is not leaving the add row.
      const to = e.relatedTarget as Element | null
      if (to?.closest?.('[data-overlay-root]')) return
      if (!e.currentTarget.contains(to) && !(e.target as HTMLInputElement).value) onClose()
    }}>
      <QuickAdd onAdd={(input) => add(input, false)} onAddAndOpen={(input) => add(input, true)} onAddMany={onAddMany} reuseProjectId={project && isReusable(project) ? project.id : null} projectId={project?.id ?? null} projects={projects} labels={labels} hideHint autoFocus placeholder={wide ? t('Add a task to {sectionName}…', { sectionName }) : t('Add a task…')} label={t('Add a task to {sectionName}', { sectionName })} />
    </div>
  )
}

/** "+ Add section" button that turns into a name input. */
export function AddSection({ projectId, layout }: { projectId: string; layout: 'list' | 'board' }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  // A native project's Add a section (native-list-menus D2): the name field, over the list.
  const asked = useSectionRequest()
  useEffect(() => {
    if (asked?.what !== 'add' || asked.section !== projectId) return
    takeSectionRequest()
    setOpen(true)
  }, [asked, projectId])
  // On a board the field is the last column, off screen on a phone: bring it into view.
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (open) field.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [open])
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setName('')
    await createSection(projectId, name)
  }
  if (!open) {
    // On the board, a dashed column the height of the board (precision-boards-timeline D4).
    if (layout === 'board') return (
      <button type="button" className="ui-column-add" data-add-section onClick={() => setOpen(true)}>
        <Icon name="plus" size="sm" />{t('Add a section')}
      </button>
    )
    return (
      <Button variant="ghost" size="sm" className="text-meta text-muted" data-add-section onClick={() => setOpen(true)}>
        {t('+ Add section')}
      </Button>
    )
  }
  return (
    <form onSubmit={(e) => void submit(e)} className={layout === 'board' ? 'ui-column-add' : 'max-w-xs'}>
      <input ref={field} className="ui-input py-1 text-body" autoFocus placeholder={t('Section name, Enter to add')} aria-label={t('New section name')} value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); setName('') } }}
        onBlur={() => { if (!name.trim()) setOpen(false) }} />
    </form>
  )
}
