// The "Fields…" dialog of a project (OpenSpec custom-fields, "Managing
// definitions"), of a workspace the user owns (workspace-fields) or of every
// project (global-fields, from Settings → Data): list, add,
// rename, edit options, reorder (drag or Alt+↑/↓) and delete the field
// definitions. Every action is an ordinary op through lib/fields.ts, so it works
// offline and converges; every action is reachable with the keyboard. Offered to
// editors and above only (the project menu hides it from viewers) and, for a
// workspace, to its owner.
import { useMemo, useRef, useState, type DragEvent, type FormEvent, type KeyboardEvent } from 'react'
import { useMembership, useProjectFieldRows, useProjects, useProjectsOfEveryWorkspace, useTaskRowsOfProjects, useWorkspaceMembers, useWorkspaceState } from '../lib/localData'
import {
  ALL_WORKSPACES, countValues, createField, createGlobalField, createWorkspaceField, FIELD_TYPES, FieldError, fieldDescendants, fieldWorkspace, isGlobalField, isWorkspaceField, liveFields, MAX_FIELDS, parseOptions,
  renameField, reorderField, setFieldOptions, workspaceFields, fieldDefault, formatValue, hasOptions, setFieldDefault,
} from '../lib/fields'
import { FieldRow } from './task-detail/FieldsGroup'
import { deleteFieldUndoable } from '../lib/undoActions'
import { withUndoToast } from './undoable'
import { useApplicableFields, useFieldDefs, useFieldPlacement } from './useFields'
import type { FieldDef, FieldType, Project, Task, Workspace } from '../lib/types'
import { Button, ConfirmDialog, Field, IconButton, Input, Select, Textarea, Dialog, ErrorText } from '../ui'
import { HelpLink } from './help/HelpLink'
import { t } from '../lib/i18n'
import { act } from './actionError'
import { messageOf } from '../lib/errorText'
import { workspaceLabel } from './workspaceNav'
import { composing } from '../lib/composeKey'

const typeLabel = (item: string) => FIELD_TYPES.find((x) => x.type === item)?.label ?? item

type FieldInput = { name: string; type: FieldType; options?: string }

/** The dialog of a project (its own fields, after the global, the workspace's and the inherited ones), of a workspace, or of every project. */
export function FieldsDialog(props: { project: Project; onClose: () => void } | { workspace: Workspace; onClose: () => void } | { everyProject: true; onClose: () => void }) {
  if ('everyProject' in props) return <WorkspaceFieldsDialog onClose={props.onClose} />
  return 'workspace' in props ? <WorkspaceFieldsDialog workspace={props.workspace} onClose={props.onClose} /> : <ProjectFieldsDialog project={props.project} onClose={props.onClose} />
}

/** A group of fields the dialog lists read-only: the global ones, a workspace's or an ancestor's. */
function ReadOnlyFields({ id, heading, defs }: { id: string; heading: string; defs: FieldDef[] }) {
  return (
    <section className="space-y-1.5" aria-label={heading} data-inherited-fields={id}>
      <h3 className="text-meta font-semibold text-muted">{heading}</h3>
      <ul className="divide-y divide-default rounded-card border border-default">
        {defs.map((d) => (
          <li key={d.id} data-field-inherited={d.id} className="flex items-center gap-2 px-3 py-2">
            <span className="user-text min-w-0 flex-1 truncate text-body text-default">{d.name}</span>
            <span className="shrink-0 text-meta text-faint">{typeLabel(d.type)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ProjectFieldsDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const defs = useProjectFieldRows(project.id)
  const live = useMemo(() => liveFields(project.id, defs), [project.id, defs])
  // Inherited fields (inherited-custom-fields) and the workspace's (workspace-fields):
  // read-only here, and the tasks of every sub-project, which hold values of this project's fields too.
  const projects = useProjects()
  const place = useFieldPlacement()
  const workspaces = useWorkspaceState().list
  const applicable = useApplicableFields()(project.id)
  const inherited = useMemo(() => applicable.filter((d) => d.project_id !== project.id), [applicable, project.id])
  const groupOf = useMemo(() => (d: FieldDef) => (isWorkspaceField(d) ? `workspace:${fieldWorkspace(d, place)}` : d.project_id), [place])
  const groups = useMemo(() => {
    const out: { key: string; name: string; workspace: boolean; global: boolean; defs: FieldDef[] }[] = []
    for (const d of inherited) {
      const key = groupOf(d)
      const last = out[out.length - 1]
      if (last?.key === key) {
        last.defs.push(d)
        continue
      }
      const ws = isWorkspaceField(d) ? workspaces.find((w) => w.id === fieldWorkspace(d, place)) : undefined
      out.push({
        key, workspace: isWorkspaceField(d) && !isGlobalField(d), global: isGlobalField(d), defs: [d],
        name: isGlobalField(d) ? t('Every project') : isWorkspaceField(d) ? (ws ? workspaceLabel(ws.name, ws.default) : '') : projects.find((p) => p.id === d.project_id)?.name ?? '',
      })
    }
    return out
  }, [inherited, projects, workspaces, place, groupOf])
  const subtree = useMemo(() => [project.id, ...fieldDescendants(project.id, projects)], [project.id, projects])
  const tasks = useTaskRowsOfProjects(subtree)
  const shared = !!useMembership(project.id)
  const clashOf = (d: FieldDef) => {
    const key = d.name.trim().toLocaleLowerCase()
    const other = inherited.find((i) => i.name.trim().toLocaleLowerCase() === key)
    return other ? groups.find((g) => g.key === groupOf(other))?.name ?? '' : null
  }
  const fromProject = groups.some((g) => !g.workspace && !g.global)
  const fromWorkspace = groups.some((g) => g.workspace)
  const fromEvery = groups.some((g) => g.global)
  return (
    <Dialog title={t('Fields of {name}', { name: project.name })} onClose={onClose} size="md" testId="fields-dialog">
      <div className="space-y-4">
        <p className="text-meta text-muted">
          {t('Typed values every task of this project can hold, shown in the task panel, on cards and in the columns layout, and usable in filters. At most {max} fields.', { max: MAX_FIELDS })}{' '}<HelpLink screen="project-fields" topic={t('Custom fields')} />
        </p>
        {groups.map((g) => <ReadOnlyFields key={g.key} id={g.key} defs={g.defs} heading={g.global ? t('For every project') : t('From {name}', { name: g.name })} />)}
        {groups.length > 0 && (
          <p className="text-meta text-muted" data-inherited-note>
            {[
              fromProject && t('Inherited fields are edited in the project that defines them.'),
              fromWorkspace && t('Workspace fields are edited in the workspace’s settings.'),
              fromEvery && t('Fields for every project are edited in Settings → Data.'),
            ].filter(Boolean).join(' ')}
            {shared && <> {t('People this project is shared with see them only if they can also see that project.')}</>}
          </p>
        )}
        <FieldList live={live} tasks={tasks} clashOf={clashOf} empty={groups.length > 0 ? t('No fields of its own yet.') : t('No fields yet.')} />
        <AddField create={(input) => createField(project.id, input)} disabled={applicable.length >= MAX_FIELDS} />
      </div>
    </Dialog>
  )
}

/**
 * A workspace's own fields (workspace-fields), for its owner only, after the
 * global fields read-only; or, without a workspace, the global fields
 * (global-fields): they apply to every project of the person's own.
 */
function WorkspaceFieldsDialog({ workspace, onClose }: { workspace?: Workspace; onClose: () => void }) {
  const id = workspace?.id ?? ALL_WORKSPACES
  const defs = useFieldDefs()
  const place = useFieldPlacement()
  const live = useMemo(() => workspaceFields(id, place, defs), [id, place, defs])
  const global = useMemo(() => (workspace ? workspaceFields(ALL_WORKSPACES, place, defs) : []), [workspace, place, defs])
  const workspaces = useWorkspaceState().list
  const everyProject = useProjectsOfEveryWorkspace()
  const projectIds = useMemo(() => everyProject.filter((p) => (workspace ? place.project(p.id) === id : place.mine(p.id))).map((p) => p.id), [everyProject, place, workspace, id])
  const tasks = useTaskRowsOfProjects(projectIds)
  // A clash that arrived through sync or a move: a global field, another
  // workspace's field (for a global field) or a project's own field of the same name.
  const clashOf = (d: FieldDef) => {
    const key = d.name.trim().toLocaleLowerCase()
    const same = (o: FieldDef) => o.id !== d.id && o.name.trim().toLocaleLowerCase() === key
    if (global.some(same)) return t('Every project')
    const ws = workspace ? undefined : workspaces.find((w) => place.owns(w.id) && workspaceFields(w.id, place, defs).some(same))
    if (ws) return workspaceLabel(ws.name, ws.default)
    const p = everyProject.find((x) => projectIds.includes(x.id) && liveFields(x.id, defs).some(same))
    return p ? p.name : null
  }
  const others = useWorkspaceMembers().some((m) => !!workspace && m.workspaceId === workspace.id && m.userId !== workspace.ownerId)
  const title = workspace ? t('Fields of {name}', { name: workspaceLabel(workspace.name, workspace.default) }) : t('Fields of every project')
  return (
    <Dialog title={title} onClose={onClose} size="md" testId="fields-dialog">
      <div className="space-y-4">
        <p className="text-meta text-muted">
          {workspace
            ? t('Fields every project of this workspace has, before its own. At most {max} fields.', { max: MAX_FIELDS })
            : t('Fields every project of yours has, in every workspace, before its own. Only you see them. At most {max} fields.', { max: MAX_FIELDS })}{' '}<HelpLink screen="project-fields" topic={t('Custom fields')} />
        </p>
        {others && <p className="text-meta text-muted" data-workspace-fields-private>{t('Only you see these fields; other members of the workspace do not.')}</p>}
        {global.length > 0 && <>
          <ReadOnlyFields id={`workspace:${ALL_WORKSPACES}`} heading={t('For every project')} defs={global} />
          <p className="text-meta text-muted" data-inherited-note>{t('Fields for every project are edited in Settings → Data.')}</p>
        </>}
        <FieldList live={live} tasks={tasks} clashOf={clashOf} empty={global.length > 0 ? t('No fields of its own yet.') : t('No fields yet.')} />
        <AddField create={(input) => (workspace ? createWorkspaceField(workspace, input) : createGlobalField(input))} disabled={live.length + global.length >= MAX_FIELDS} />
      </div>
    </Dialog>
  )
}

/** The editable fields, with drag and keyboard reordering and the delete confirmation. */
function FieldList({ live, tasks, clashOf, empty }: { live: FieldDef[]; tasks: Task[]; clashOf: (d: FieldDef) => string | null; empty: string }) {
  const [removing, setRemoving] = useState<FieldDef | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const focusRow = (id: string) => window.setTimeout(() => listRef.current?.querySelector<HTMLElement>(`[data-field-def="${id}"] [data-field-handle]`)?.focus(), 30)
  const move = async (id: string, delta: -1 | 1) => {
    if (await reorderField(id, delta)) focusRow(id)
  }
  const onHandleKey = (e: KeyboardEvent, id: string) => {
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault()
      act(move(id, e.key === 'ArrowUp' ? -1 : 1))
    }
  }
  const onDrop = async (e: DragEvent, target: string) => {
    e.preventDefault()
    const from = live.findIndex((d) => d.id === dragId)
    const to = live.findIndex((d) => d.id === target)
    setDragId(null)
    if (from < 0 || to < 0 || from === to) return
    const id = live[from].id
    for (let i = 0; i < Math.abs(to - from); i++) await reorderField(id, to > from ? 1 : -1)
  }
  return (
    <>
      {live.length === 0 ? (
        <p className="text-body text-faint">{empty}</p>
      ) : (
        <ul ref={listRef} className="divide-y divide-default rounded-card border border-default" aria-label={t('Fields')}>
          {live.map((d, i) => (
            <FieldItem key={d.id} def={d} first={i === 0} last={i === live.length - 1} dragging={dragId === d.id}
              onMove={(delta) => act(move(d.id, delta))} onHandleKey={(e) => onHandleKey(e, d.id)}
              onDragStart={() => setDragId(d.id)} onDrop={(e) => void onDrop(e, d.id)}
              onDelete={() => setRemoving(d)} tasks={tasks} clash={clashOf(d)} />
          ))}
        </ul>
      )}
      {removing && (
        <ConfirmDialog title={t('Delete the field “{name}”?', { name: removing.name })} confirmLabel={t('Delete field')}
          consequence={valuesText(countValues(removing.id, tasks))}
          onConfirm={() => withUndoToast(deleteFieldUndoable(removing.id))} onCancel={() => setRemoving(null)} />
      )}
    </>
  )
}

/** The delete confirmation (spec: it states how many tasks hold a value). */
export function valuesText(n: number): string {
  if (n === 0) return t('No task holds a value for it.')
  return t('{n, plural, one {Values on # task are kept but hidden.} other {Values on # tasks are kept but hidden.}}', { n })
}

function FieldItem({ def, first, last, dragging, tasks, clash, onMove, onHandleKey, onDragStart, onDrop, onDelete }: {
  def: FieldDef; first: boolean; last: boolean; dragging: boolean; tasks: Task[]
  /** The project or workspace an inherited field of the same name comes from (a clash after a move), or null. */
  clash: string | null
  onMove: (delta: -1 | 1) => void; onHandleKey: (e: KeyboardEvent) => void
  onDragStart: () => void; onDrop: (e: DragEvent) => void; onDelete: () => void
}) {
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(def.name)
  const [error, setError] = useState<string | null>(null)
  const [editingOptions, setEditingOptions] = useState(false)
  const [editingDefault, setEditingDefault] = useState(false)
  const preset = fieldDefault(def)
  const nameRef = useRef<HTMLInputElement>(null)
  const saveName = async () => {
    try {
      await renameField(def.id, name)
      setError(null)
      setRenaming(false)
    } catch (err) {
      setError(err instanceof FieldError ? err.message : String(err))
      nameRef.current?.focus()
    }
  }
  const ghost = dragging ? 'opacity-50' : '' // tone-lint-allow: the dragged field's ghost
  return (
    <li data-drag-id="field-definition" data-field-def={def.id} className={`space-y-2 px-3 py-2 ${ghost}`}
      draggable={!renaming && !editingOptions} onDragStart={onDragStart} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      {/* The type and the default go on a second line, or no room is left for the name. */}
      <div className="flex flex-wrap items-center gap-x-2">
        <IconButton icon="grip-vertical" label={t('Move {name} (Alt+Up or Alt+Down)', { name: def.name })} size="sm" className="shrink-0 cursor-grab" data-field-handle onKeyDown={onHandleKey} />
        {renaming ? (
          <form className="flex min-w-0 flex-1 items-center gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); void saveName() }}>
            <Input ref={nameRef} autoFocus value={name} aria-label={t('Rename {name}', { name: def.name })} aria-invalid={!!error || undefined} className="py-1.5"
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Escape') { e.stopPropagation(); setName(def.name); setError(null); setRenaming(false) } }} />
            <Button type="submit" size="sm" variant="primary">{t('Save')}</Button>
          </form>
        ) : (
          <span className="user-text min-w-0 flex-1 truncate text-body text-default">{def.name}</span>
        )}
        <span className="order-1 basis-full" aria-hidden />
        <span className="shrink-0 text-meta text-faint order-1 ps-10" data-field-type>{typeLabel(def.type)}</span>
        {!renaming && <IconButton icon="pencil" size="sm" label={t('Rename {name}', { name: def.name })} onClick={() => { setName(def.name); setRenaming(true) }} />}
        <Button size="sm" variant="ghost" className="max-w-40 shrink-0 truncate order-1" aria-expanded={editingDefault} onClick={() => setEditingDefault((v) => !v)} data-field-default-toggle>
          {preset === undefined ? t('Default') : t('Default: {value}', { value: formatValue(def, preset) })}
        </Button>
        {hasOptions(def.type) && <IconButton icon="list" size="sm" label={t('Edit the options of {name}', { name: def.name })} aria-expanded={editingOptions} onClick={() => setEditingOptions((v) => !v)} />}
        <IconButton icon="arrow-up" size="sm" label={t('Move {name} up', { name: def.name })} disabled={first} onClick={() => onMove(-1)} />
        <IconButton icon="arrow-down" size="sm" label={t('Move {name} down', { name: def.name })} disabled={last} onClick={() => onMove(1)} />
        <IconButton icon="trash-2" size="sm" label={t('Delete {name}', { name: def.name })} onClick={onDelete} />
      </div>
      {error && <ErrorText>{error}</ErrorText>}
      {clash !== null && !renaming && <p className="text-meta text-warning" data-field-clash>{t('Same name as a field from “{project}”. Rename one of them.', { project: clash })}</p>}
      {editingOptions && <OptionsEditor def={def} tasks={tasks} onDone={() => setEditingOptions(false)} />}
      {/* What a new task here starts with (field-defaults D2); existing tasks keep theirs. */}
      {editingDefault && <div data-field-default><FieldRow def={def} value={preset} readOnly={false} label={t('Default for new tasks')} onSet={(v) => setFieldDefault(def.id, v)} /></div>}
    </li>
  )
}

/**
 * The options of a choice field, one per line. A line changed in place (same
 * position, same number of lines) is a rename: tasks holding the old text are
 * rewritten on this device (spec "Rename an option").
 */
function OptionsEditor({ def, tasks, onDone }: { def: FieldDef; tasks: Task[]; onDone: () => void }) {
  const [text, setText] = useState(parseOptions(def.options).join('\n'))
  const [error, setError] = useState<string | null>(null)
  const renames = useMemo(() => renamedOptions(def.options, text), [def.options, text])
  const affected = tasks.filter((task) => !task.deleted_at && typeof task.fields?.[def.id] === 'string' && (task.fields[def.id] as string) in renames).length
  const save = async () => {
    try {
      await setFieldOptions(def.id, text, renames)
      onDone()
    } catch (err) {
      setError(err instanceof FieldError ? err.message : String(err))
    }
  }
  return (
    <div className="space-y-2">
      <Field label={t('Options, one per line')} error={error ?? undefined}
        description={affected > 0 ? t('{n, plural, one {# task will be updated.} other {# tasks will be updated.}}', { n: affected }) : undefined}>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} />
      </Field>
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="secondary" onClick={onDone}>{t('Cancel')}</Button>
        <Button size="sm" variant="primary" onClick={save}>{t('Save options')}</Button>
      </div>
    </div>
  )
}

/** Options renamed in place: same count of lines, a line at the same position changed. */
export function renamedOptions(before: string, after: string): Record<string, string> {
  const a = parseOptions(before)
  const b = parseOptions(after)
  const out: Record<string, string> = {}
  if (a.length !== b.length) return out
  a.forEach((o, i) => { if (o !== b[i] && !b.includes(o)) out[o] = b[i] })
  return out
}

function AddField({ create, disabled }: { create: (input: FieldInput) => Promise<string>; disabled: boolean }) {
  const [name, setName] = useState('')
  const [type, setType] = useState<FieldType>('text')
  const [options, setOptions] = useState('')
  const [error, setError] = useState<{ message: string; field: string } | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const optionsRef = useRef<HTMLTextAreaElement>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await create({ name, type, options })
      setName('')
      setOptions('')
      setError(null)
      nameRef.current?.focus()
    } catch (err) {
      const f = err instanceof FieldError ? err.field : 'name'
      setError({ message: messageOf(err), field: f })
      // Keep focus on the input that needs fixing (spec "Duplicate name").
      ;(f === 'options' ? optionsRef.current : nameRef.current)?.focus()
    }
  }
  return (
    <form onSubmit={submit} className="space-y-3 rounded-card border border-dashed border-input p-3" aria-label={t('Add a field')}>
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
        <Field label={t('Name')} error={error?.field === 'name' ? error.message : undefined}>
          <Input ref={nameRef} value={name} disabled={disabled} onChange={(e) => setName(e.target.value)} placeholder={t('Cost')} />
        </Field>
        <Field label={t('Type')}>
          <Select value={type} disabled={disabled} onChange={(e) => setType(e.target.value as FieldType)}>
            {FIELD_TYPES.map((item) => <option key={item.type} value={item.type}>{item.label}</option>)}
          </Select>
        </Field>
      </div>
      {hasOptions(type) && (
        <Field label={t('Options, one per line')} error={error?.field === 'options' ? error.message : undefined}>
          <Textarea ref={optionsRef} value={options} rows={3} onChange={(e) => setOptions(e.target.value)} placeholder={t('Quote\nOrdered\nDone')} />
        </Field>
      )}
      {error && error.field === 'type' && <ErrorText>{error.message}</ErrorText>}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" size="sm" icon="plus" disabled={disabled}>{disabled ? t('At most {MAX_FIELDS} fields', { MAX_FIELDS }) : t('Add field')}</Button>
      </div>
    </form>
  )
}
