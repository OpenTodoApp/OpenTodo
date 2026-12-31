import { type FormEvent, type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button, Icon, MenuItem, MenuSeparator, Menu, pushOverlay, SIDEBAR_GROUP_ACTION, SidebarGroup, SidebarGroupAction, SidebarItem, StatusDot } from '../ui'
import { inlineKey } from '../lib/direction'
import { composing } from '../lib/composeKey'
import { beginDrag } from '../lib/dnd'
import { t } from '../lib/i18n'
import { allProjectRows } from '../lib/localData'
import { moveProjectBy, moveProjectTo } from '../lib/move'
import { createProject } from '../lib/ops'
import { collapseAllProjects, expandAllProjects, expandAncestorsOf, projectPath, siblingEdges, toggleCollapsedProject, type ProjectNode, type ProjectTree } from '../lib/projects'
import { canEditProject, canEditTasks, roleOf, sharedWithOthers } from '../lib/sharing'
import { flattenTree } from '../lib/tree'
import type { Membership, Project } from '../lib/types'
import { act } from './actionError'
import { dragFeedback, dropTarget, sameDrop, zoneUnder, type DropAt } from './listDrop'
import { renameProject } from './menus/projectAppearance'
import { sortProjectsByName } from './menus/projectMenu'
import { prefersReducedMotion } from './motion'
import { ProjectMark } from './ProjectMark'
import { ProjectPickerField } from './ProjectPickerField'
import { ProjectRowMenu } from './ProjectRowMenu'
import { navigateFromSidebar, type Route } from './router'
import { SidebarAppearance } from './sidebarAppearanceLazy'
import { MAX_INDENT } from './TaskRow'
import { taskDrop } from './taskDrop'
import { requestTemplateDialog } from './TemplateDialogHost'
import { openTasksLabel } from './useSidebarCounts'
import type { SidebarFind } from './useSidebarFind'
import { withSharingOffer } from './parentSharing'

/** Indentation per level in the sidebar (16 px, ux-feedback-2 D6); capped so a deep tree still fits a 360 px screen. */
const INDENT_REM = 1

/** The indent level a project dropped before or after row `n` lands on (listDrop dropTarget): after an open parent it is its first child's. */
function dropLevel(n: { depth: number; children: unknown[] }, zone: 'before' | 'after', isCollapsed: boolean, rail: boolean): number {
  if (rail) return 0
  return Math.min(zone === 'after' && n.children.length > 0 && !isCollapsed ? n.depth + 1 : n.depth, MAX_INDENT)
}

/** 2 px between project rows; 6 px after the last row of an expanded top-level project's subtree (ux-feedback-2 D6). */
const rowGap = (rows: readonly { depth: number }[], i: number) => (rows[i].depth > 0 && (rows[i + 1]?.depth ?? 0) === 0 ? 'mb-1.5' : 'mb-0.5')

/**
 * Where an ancestor's guide line runs, from the row's left edge at that ancestor's
 * indentation (ux-feedback-2 D6): past the chevron slot (16 px) and the item's
 * padding (8 px), at the centre of its 20 px leading dot or icon.
 */
const GUIDE_OFFSET_PX = 34

/** One guide line per ancestor level beside a sub-project's row, bridging the 2 px gap below it; decoration only. */
function GuideLines({ levels }: { levels: number }) {
  return <>{Array.from({ length: levels }, (_, a) => (
    <span key={a} aria-hidden="true" data-guide-line={a} className="pointer-events-none absolute -bottom-0.5 top-0 w-px bg-(--ot-border)"
      style={{ insetInlineStart: `calc(${a * INDENT_REM}rem + ${GUIDE_OFFSET_PX}px)` }} />
  ))}</>
}

/**
 * Navigating to a sub-project reveals it: its ancestors leave the collapsed set.
 * Only on a real route change, not on mount or on project edits, so a reload (or a
 * remote op) never undoes what the user collapsed on this device.
 */
export function useRevealProject(route: Route) {
  const lastRoute = useRef<string | null>(null)
  useEffect(() => {
    const key = route.view === 'project' ? route.id : null
    const prev = lastRoute.current
    lastRoute.current = key ?? ''
    if (key === null || prev === null || prev === key) return
    void allProjectRows().then((all) => expandAncestorsOf(key, all))
  }, [route])
}

/** The tree's open edits (New project, a rename), held by the Sidebar so a trip to the Notes space keeps them. */
export function useProjectEdits() {
  const [adding, setAdding] = useState(false)
  const [parentId, setParentId] = useState('')
  const [renamingProject, setRenamingProject] = useState<string | null>(null)
  return { adding, setAdding, parentId, setParentId, renamingProject, setRenamingProject }
}

/** The Projects group: the project tree, with its drag, keyboard moves, inline rename and New project form. */
export function ProjectsGroup({ route, collapsed, drawer, tree, projects, collapsedSet, memberMap, byProject, unread, find, edits, open, onToggle, onOpen, countsAll, countMode }: {
  route: Route; collapsed: boolean; drawer: boolean; tree: ProjectTree; projects: Project[]; collapsedSet: ReadonlySet<string>; memberMap: Map<string, Membership>
  byProject: ReadonlyMap<string, number>; unread: ReadonlyMap<string, number>; find: SidebarFind; edits: ReturnType<typeof useProjectEdits>
  open: boolean; onToggle: () => void; onOpen: () => void; countsAll: boolean; countMode: 'always' | 'hover'
}) {
  const { adding, setAdding, parentId, setParentId, renamingProject, setRenamingProject } = edits
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  // Manual ordering (OpenSpec `manual-ordering`): a project's position is a project
  // field, so only its owner or an admin may move it (project-sharing roles).
  const movable = (id: string) => canEditProject(roleOf(id, memberMap))
  const { finding, found, rows, shownRows, isActiveMatch } = find

  function startAdding() {
    setParentId('') // Top level: nested only by picking a parent (new-project-top-level, #1759)
    onOpen()
    setAdding(true)
  }

  const focusRow = (id: string | null) => {
    if (id) document.querySelector<HTMLElement>(`[data-project-id="${id}"]`)?.focus()
  }
  // A moved row is re-inserted in the DOM, which can drop focus: restore it once
  // the reordered tree renders.
  const refocus = useRef<string | null>(null)
  useEffect(() => {
    if (!refocus.current) return
    const id = refocus.current
    refocus.current = null
    if (document.activeElement?.getAttribute('data-project-id') !== id) focusRow(id)
  }, [rows])

  // Drag and drop of sidebar projects (lib/dnd): the top or bottom quarter of a row
  // places before / after it (among its siblings), the middle nests inside it
  // (project-hierarchy re-parenting). Keyboard alternatives: Alt+Up/Down, and `m`.
  const [dropAt, setDropAt] = useState<DropAt | null>(null)
  // While a project is dragged, its drop position is the only indicator: the ring
  // lib/dnd's drop-active state draws for tasks dropped on a project stays off (issue 544).
  const [movingProject, setMovingProject] = useState(false)
  const feedback = dragFeedback(prefersReducedMotion())
  const treeRef = useRef(tree)
  treeRef.current = tree
  const collapsedRef = useRef(collapsedSet)
  collapsedRef.current = collapsedSet
  function startDrag(e: React.PointerEvent, n: ProjectNode) {
    if (!movable(n.id)) return
    const own = new Set(flattenTree([n]).map((x) => x.id))
    let current: DropAt | null = null
    const show = (d: DropAt | null) => {
      if (sameDrop(d, current)) return
      current = d
      setDropAt(d)
    }
    beginDrag(e, {
      label: n.item.name,
      onMove: (target, _x, y) => {
        setMovingProject(true)
        const id = target?.startsWith('project:') ? target.slice('project:'.length) : null
        const zone = id && !own.has(id) ? zoneUnder('data-project-row', id, y, true) : null
        show(id && zone ? { id, zone } : null)
      },
      onDrop: () => {
        const d = current
        const row = d ? treeRef.current.nodes.get(d.id) : undefined
        if (!d || !row) return
        const entry = dropTarget({ id: row.id, parent: row.parent, expanded: row.children.length > 0 && !collapsedRef.current.has(row.id) }, d.zone)
        if (entry.parent_id) void toggleCollapsedProject(entry.parent_id, false)
        act(withSharingOffer(n.id, () => moveProjectTo(n.id, entry)))
      },
      onEnd: () => { show(null); setMovingProject(false) },
    })
  }

  /** Left collapses (or climbs to the parent), Right expands (or descends to the first child). Alt+Up/Down reorders. */
  function onRowKey(e: KeyboardEvent<HTMLButtonElement>, n: ProjectNode) {
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      // Keyboard move among siblings (manual-ordering); the row keeps focus.
      e.preventDefault()
      e.stopPropagation()
      const up = e.key === 'ArrowUp'
      refocus.current = n.id
      act(moveProjectBy(n.id, e.shiftKey ? (up ? 'top' : 'bottom') : up ? -1 : 1))
      return
    }
    if (inlineKey(e) !== 'ArrowLeft' && inlineKey(e) !== 'ArrowRight') return
    e.preventDefault()
    e.stopPropagation()
    const has = n.children.length > 0
    if (inlineKey(e) === 'ArrowLeft') {
      if (has && !collapsedSet.has(n.id)) void toggleCollapsedProject(n.id, true)
      else focusRow(n.parent)
    } else if (has && collapsedSet.has(n.id)) void toggleCollapsedProject(n.id, false)
    else if (has) focusRow(n.children[0].id)
  }

  return (
    <SidebarGroup title={t('Projects')} collapsible open={open} onToggle={onToggle} count={projects.length} collapsed={collapsed} actions={(<>
      <SidebarGroupAction active={route.view === 'projects'} onClick={() => navigateFromSidebar({ view: 'projects' })} aria-label={t('All projects')}>{t('All')}</SidebarGroupAction>
      <SidebarGroupAction ref={find.findOpener} onClick={() => (finding ? find.closeFind() : find.openFind())} aria-label={t('Find in the sidebar')} aria-pressed={finding} active={finding}><Icon name="search" size="xs" /></SidebarGroupAction>
      <ProjectsGroupMenu projects={projects} sortable={tree.roots.filter((n) => movable(n.id)).length > 1} onNew={startAdding} />
    </>)}>
      <ul role="tree">
        {shownRows.map((n, i) => {
          const p = n.item
          const levels = collapsed ? 0 : Math.min(n.depth, MAX_INDENT)
          const has = n.children.length > 0
          const isCollapsed = collapsedSet.has(n.id)
          const count = byProject.get(n.id)
          const drop = dropAt?.id === n.id ? dropAt.zone : null
          const editing = renamingProject === n.id && !collapsed && movable(n.id)
          return (
            <li data-drag-id="sidebar-project" key={n.id} role="treeitem" aria-level={n.depth + 1} aria-expanded={has ? !isCollapsed : undefined}
              data-project-row={n.id} data-menu-row data-drop-target={`project:${n.id}`} data-task-drop={canEditTasks(roleOf(n.id, memberMap)) ? taskDrop.project(n.id) : undefined}
              onPointerDown={!editing && movable(n.id) ? (e) => startDrag(e, n) : undefined}
              className={`group relative flex items-center rounded-control ${countsAll ? 'ui-swap-row ' : collapsed ? '' : 'ui-room-row '}${movingProject ? '' : 'data-drop-active:ring-2 data-drop-active:ring-accent'} ${rowGap(shownRows, i)} ${drop === 'inside' ? feedback.inside : ''}`} style={{ paddingInlineStart: collapsed ? 0 : `${levels * INDENT_REM}rem` }}>
              <GuideLines levels={levels} />
              {(drop === 'before' || drop === 'after') && (
                // The task list's line with a dot, starting at the level the project lands on.
                <span aria-hidden="true" data-drop-indicator={drop} data-drop-level={dropLevel(n, drop, isCollapsed, collapsed)}
                  className={`${feedback.line} ${drop === 'before' ? '-top-px' : '-bottom-px'}`}
                  style={{ insetInlineStart: `${dropLevel(n, drop, isCollapsed, collapsed) * INDENT_REM + 0.25}rem` }} />
              )}
              {!collapsed && (
                // On touch the slot widens with its 44 px chevron, which then reaches at most 4 px under the destination (ux-fixes-phone, audit M11).
                <span className="flex h-6 w-4 shrink-0 items-center justify-center pointer-coarse:w-9">
                  {has && (
                    <button type="button" tabIndex={-1} aria-label={isCollapsed ? t('Expand {name}', { name: p.name }) : t('Collapse {name}', { name: p.name })}
                      onClick={() => void toggleCollapsedProject(n.id)}
                      className="flex h-5 w-4 items-center justify-center rounded-chip text-meta text-faint hover:bg-sunken hover:text-muted dark:hover:bg-raised pointer-fine:-mx-1 pointer-fine:h-6 pointer-fine:w-6 pointer-coarse:-mx-1 pointer-coarse:-my-2.5 pointer-coarse:h-11 pointer-coarse:w-11">
                      <Icon name="chevron-right" size="xs" className={`transition-transform duration-(--duration-ui) ${isCollapsed ? '' : 'rotate-90'}`} />
                    </button>
                  )}
                </span>
              )}
              {editing ? (
                <ProjectNameEditor project={p} drawer={drawer} onDone={(restoreFocus) => {
                  setRenamingProject((id) => id === n.id ? null : id)
                  if (restoreFocus) requestAnimationFrame(() => focusRow(n.id))
                }} />
              ) : <SidebarItem
                data-project-id={n.id}
                data-find-active={isActiveMatch('project', n.id) || undefined}
                className={isActiveMatch('project', n.id) ? 'ring-2 ring-focus' : found && !found.matched.has(n.id) ? 'text-faint' : undefined}
                depth={n.depth}
                active={route.view === 'project' && route.id === n.id}
                collapsed={collapsed}
                onClick={() => navigateFromSidebar({ view: 'project', id: n.id })}
                onKeyDown={(e: KeyboardEvent<HTMLButtonElement>) => onRowKey(e, n)}
                label={p.name}
                title={collapsed ? undefined : projectPath(p, projectById)}
                leading={<ProjectMark project={p} />}
                // The row's end over the name with a mouse (sidebar-room D4): the shared mark and the count in the trail, the unread dot inline.
                trail="room"
                reveal={sharedWithOthers(memberMap.get(n.id)) ? <span className="text-faint" data-shared-mark><Icon name="users" size={14} /></span> : null}
                badge={<>
                  {sharedWithOthers(memberMap.get(n.id)) && <span className="sr-only">{t('Shared project')}</span>}
                  {unread.get(n.id) ? <StatusDot label={t('Unread changes')} data-unread /> : null}
                </>}
                count={count} countMode={countsAll ? 'swap' : countMode} countLabel={openTasksLabel(count)}
                aria-description={count && isCollapsed && has ? t('Open tasks including sub-projects') : undefined}
              />}
              {!collapsed && <ProjectRowMenu project={p} movable={movable(n.id)} edges={siblingEdges(tree, n)} appearance
                onRename={() => setRenamingProject(n.id)} className={countsAll && !editing ? 'ui-swap-menu' : countsAll ? 'hover-reveal' : 'ui-room-menu hover-reveal'} />}
            </li>
          )
        })}
      </ul>
      {adding && !collapsed && <NewProjectForm projects={projects} parentId={parentId} onParent={setParentId} onDone={() => setAdding(false)} />}
      {projects.length === 0 && !adding && !collapsed && <p className="px-2 py-1 text-meta text-faint">{t('No projects yet.')}</p>}
    </SidebarGroup>
  )
}

/** The Projects header's menu: add, fold, and sort the top level by name once (sort-projects-by-name). */
function ProjectsGroupMenu({ projects, sortable, onNew }: { projects: Project[]; sortable: boolean; onNew: () => void }) {
  return (
    <Menu kind="menu" label={t('Add or fold projects')} title={t('Projects')} trigger={<Icon name="plus" size="xs" />}
      triggerClassName={SIDEBAR_GROUP_ACTION} width="sm:w-56">
      <MenuItem label={t('New project')} icon="plus" onSelect={onNew} />
      <MenuItem label={t('From a template…')} icon="copy" onSelect={requestTemplateDialog} />
      <MenuSeparator />
      <MenuItem label={t('Collapse all')} icon="chevrons-down-up" onSelect={() => void collapseAllProjects(projects)} />
      <MenuItem label={t('Expand all')} icon="chevrons-up-down" onSelect={() => void expandAllProjects()} />
      {sortable && <MenuItem label={t('Sort by name')} icon="list-ordered" onSelect={() => sortProjectsByName(null)} />}
    </Menu>
  )
}

/** Replaces the project link while its name is being edited. */
function ProjectNameEditor({ project, drawer, onDone }: { project: Project; drawer: boolean; onDone: (restoreFocus: boolean) => void }) {
  const [name, setName] = useState(project.name)
  const initial = useRef(project.name)
  const field = useRef<HTMLInputElement>(null)
  const done = useRef(false)
  const finish = useCallback((restoreFocus: boolean) => {
    if (done.current) return false
    done.current = true
    onDone(restoreFocus)
    return true
  }, [onDone])
  useEffect(() => {
    field.current?.focus({ preventScroll: true })
    field.current?.select()
  }, [])
  // The drawer intercepts Escape at window capture. Cancel the edit before closing the drawer.
  useEffect(() => {
    if (drawer) return pushOverlay(() => finish(true)).pop
  }, [drawer, finish])
  function save(restoreFocus: boolean) {
    if (finish(restoreFocus) && name.trim() !== initial.current) act(renameProject(project, name))
  }
  return <input ref={field} data-project-rename className="ui-input min-h-9 min-w-0 flex-1 py-0.5 pointer-fine:min-h-8 max-md:min-h-12"
    aria-label={t('Project name')} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => save(false)}
    onKeyDown={(e) => {
      if (e.nativeEvent.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') finish(true)
      else save(true)
    }} />
}

/**
 * The sidebar's inline New project form, under the last project. It opens from the
 * + menu, often below the fold with a long list (GitHub issue 997), and on a phone that
 * menu is a bottom sheet over an app that is inert while it is open, so the field
 * cannot take focus as it renders. Once the menu has closed (its cleanup runs before
 * this effect, in the same pass as the tap, so a phone still opens its keyboard), the
 * field takes focus and the whole form, buttons included, scrolls into view.
 */
function NewProjectForm({ projects, parentId, onParent, onDone }: { projects: Project[]; parentId: string; onParent: (id: string) => void; onDone: () => void }) {
  const [name, setName] = useState('')
  const [color, setColor] = useState<string>()
  const [icon, setIcon] = useState<string | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    field.current?.focus({ preventScroll: true })
    form.current?.scrollIntoView?.({ block: 'nearest' })
  }, [])
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const id = await createProject({ name, parent_id: parentId || null, color, icon })
    if (parentId) await toggleCollapsedProject(parentId, false)
    onDone()
    navigateFromSidebar({ view: 'project', id })
  }
  return (
    <form ref={form} onSubmit={(e) => void submit(e)} className="space-y-1 scroll-mb-4 px-1 pt-1" data-new-project-form>
      <div className="flex items-center gap-1">
        <SidebarAppearance color={color} onColor={setColor} icon={icon} onIcon={setIcon} />
        <input ref={field} className="ui-input min-w-0 flex-1" placeholder={t('Project name')} value={name} onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => !composing(e) && e.key === 'Escape' && onDone()} />
      </div>
      <ProjectPickerField label={t('Parent project')} projects={projects} value={parentId || null} onChange={(id) => onParent(id ?? '')}
        rankContext="project.parent" inbox={false} noneLabel={t('Top level')} className="py-1 text-meta" />
      <div className="flex gap-1">
        <Button type="submit" variant="primary" size="sm" className="flex-1">{t('Create')}</Button>
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>{t('Cancel')}</Button>
      </div>
    </form>
  )
}
