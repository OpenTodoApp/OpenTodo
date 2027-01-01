// The parts of the rule editor (OpenSpec change automation-rules, design D11):
// the trigger, the condition and the actions. Each part edits one whole value;
// the dialog saves them through createRule/updateRule.
import { useState, type ReactNode } from 'react'
import { RULE_DUE, RULE_START, RULE_STATE, TASK_CHANGE_FIELDS, type TaskChangeField, type Label, type Priority, type Project, type RuleActions, type RuleCondition, type RuleTrigger, type RuleTriggerKind, type Section, type Webhook } from '../../lib/types'
import { t, msg, translatedMap } from '../../lib/i18n'
import { customPriorityName, priorityName } from '../../lib/priority'
import { listOf } from '../../lib/rules/match'
import { Button, Field, Input, Switch } from '../../ui'
import { Choice, LabelsField } from '../RuleEditor'
import { ProjectPickerField } from '../ProjectPickerField'

export const TRIGGER_LABEL = translatedMap<RuleTriggerKind>({
  'task.created': msg('A task is created'),
  'task.completed': msg('A task is completed'),
  'task.reopened': msg('A task is reopened'),
  'label.added': msg('A label is added'),
  'label.removed': msg('A label is removed'),
  'assigned.to_me': msg('A task is assigned to me'),
  'task.moved': msg('A task is moved'),
  'task.changed': msg('A task is changed'),
  'due.reached': msg('A task is due'),
  overdue: msg('A task’s date passes'),
  schedule: msg('On a schedule'),
  manual: msg('Only when I run it'),
  webhook: msg('When an app calls its address'),
  'note.created': msg('A note is created'),
  'note.edited': msg('A note is edited'),
  'note.label.added': msg('A note gets a label'),
})
/** A manual routine that runs on a note (notes-in-routines D2): a choice of its own in the trigger list. */
export const MANUAL_NOTE_LABEL = msg('Only when I run it on a note')
const DUE_LABEL = translatedMap({ today: msg('Today'), tomorrow: msg('Tomorrow'), 'next-week': msg('Next week'), clear: msg('No date') })
const START_LABEL = translatedMap({ someday: msg('Someday'), clear: msg('Clear the start') })
const STATE_LABEL = translatedMap({ complete: msg('Complete'), reopen: msg('Reopen'), 'wont-do': msg("Won't do") })
const CHANGE_FIELD_LABEL = translatedMap<TaskChangeField>({
  due: msg('Date'), deadline: msg('Deadline'), start: msg('Start'), project: msg('Project'), section: msg('Section'), priority: msg('Priority'), assignee: msg('Assignee'),
})
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const
const MONTH_DAYS = Array.from({ length: 31 }, (_, i) => i + 1)
const WEEKDAY_SHORT = translatedMap<string>({ 1: msg('Mon'), 2: msg('Tue'), 3: msg('Wed'), 4: msg('Thu'), 5: msg('Fri'), 6: msg('Sat'), 7: msg('Sun') })

const row = 'flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-body'

interface Names { labels: readonly Label[]; projects: readonly Project[]; sections: readonly Section[] }

function SectionSelect({ projectId, value, sections, onChange }: { projectId: string; value: string | null; sections: readonly Section[]; onChange: (id: string | null) => void }) {
  const own = sections.filter((s) => s.project_id === projectId && !s.deleted_at).sort((a, b) => a.position - b.position)
  return (
    <label className={row}>
      <span>{t('Section')}</span>
      <select className="ui-input w-44" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">{t('No section')}</option>
        {own.map((s) => <option key={s.id} value={s.id}>{s.name || t('Untitled section')}</option>)}
      </select>
    </label>
  )
}

/** A section of any project, before a project is chosen: picking one moves the task to that project and section. */
function AnySectionSelect({ projects, sections, onChange }: { projects: readonly Project[]; sections: readonly Section[]; onChange: (s: { project_id: string; section_id: string }) => void }) {
  const groups = projects.filter((p) => !p.deleted_at && !p.archived)
    .map((p) => ({ p, own: sections.filter((s) => s.project_id === p.id && !s.deleted_at).sort((a, b) => a.position - b.position) }))
    .filter((g) => g.own.length > 0)
  const byId = new Map(sections.map((s) => [s.id, s]))
  return (
    <label className={row}>
      <span>{t('Section')}</span>
      <select className="ui-input w-44" value="" disabled={!groups.length} data-rule-any-section
        onChange={(e) => { const s = byId.get(e.target.value); if (s) onChange({ project_id: s.project_id, section_id: s.id }) }}>
        <option value="">{t('Keep')}</option>
        {groups.map(({ p, own }) => (
          <optgroup key={p.id} label={p.name}>
            {own.map((s) => <option key={s.id} value={s.id}>{s.name || t('Untitled section')}</option>)}
          </optgroup>
        ))}
      </select>
    </label>
  )
}

function LabelSelect({ value, labels, onChange }: { value: string | undefined; labels: readonly Label[]; onChange: (id: string) => void }) {
  return (
    <label className={row}>
      <span>{t('Label')}</span>
      <select className="ui-input w-44" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="" disabled>{t('Choose a label')}</option>
        {labels.filter((l) => !l.deleted_at).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
      </select>
    </label>
  )
}

/** A trigger of this kind, as it starts when chosen (a schedule: Sundays at 18:00). */
export const triggerOf = (kind: RuleTriggerKind): RuleTrigger =>
  kind === 'schedule' ? { kind, at: '18:00', weekdays: [7] } : kind === 'task.changed' ? { kind, fields: ['due'] } : { kind }

/** Whether a trigger kind takes members beyond its kind (a time and days, a label, a project). */
export const triggerHasDetails = (kind: RuleTriggerKind): boolean =>
  kind === 'schedule' || kind === 'webhook' || kind === 'label.added' || kind === 'label.removed' || kind === 'task.moved' || kind === 'task.changed' || kind === 'note.label.added'

/** The members a trigger's kind takes: a schedule's time and days, a label, a project and section. */
export function TriggerDetails({ value, onChange, names, sharedProjects }: { value: RuleTrigger; onChange: (v: RuleTrigger) => void; names: Names; sharedProjects: Set<string> }) {
  const days = value.weekdays ?? []
  const monthDays = value.month_days ?? []
  const monthly = monthDays.length > 0
  return (
    <>
      {(value.kind === 'label.added' || value.kind === 'label.removed' || value.kind === 'note.label.added') && (
        <LabelSelect value={value.label_id} labels={names.labels} onChange={(id) => onChange({ kind: value.kind, label_id: id })} />
      )}
      {value.kind === 'task.moved' && (
        <>
          <div className={row}>
            <span>{t('Project')}</span>
            <ProjectPickerField label={t('Project')} projects={names.projects.filter((p) => !sharedProjects.has(p.id))} value={value.project_id ?? null} inbox={false}
              noneLabel={t('Choose a project')} rankContext="rule.project" className="w-44" onChange={(id) => onChange({ kind: 'task.moved', ...(id ? { project_id: id } : {}) })} />
          </div>
          {value.project_id && <SectionSelect projectId={value.project_id} value={value.section_id ?? null} sections={names.sections}
            onChange={(id) => onChange({ kind: 'task.moved', project_id: value.project_id, ...(id ? { section_id: id } : {}) })} />}
        </>
      )}
      {value.kind === 'task.changed' && (
        // At least one field stays chosen (task-changed-trigger D2).
        <div className="flex flex-wrap gap-1" role="group" aria-label={t('Fields')} data-change-fields>
          {TASK_CHANGE_FIELDS.map((f) => {
            const fields = value.fields ?? []
            const on = fields.includes(f)
            const next = on ? fields.filter((x) => x !== f) : TASK_CHANGE_FIELDS.filter((x) => x === f || fields.includes(x))
            return (
              <Button key={f} variant={on ? 'primary' : 'ghost'} size="sm" aria-pressed={on}
                onClick={() => next.length && onChange({ kind: 'task.changed', fields: next })}>{CHANGE_FIELD_LABEL[f]}</Button>
            )
          })}
        </div>
      )}
      {value.kind === 'schedule' && (
        <>
          <Field label={t('Time')}>
            <Input type="time" value={value.at ?? ''} onChange={(e) => onChange({ ...value, at: e.target.value })} />
          </Field>
          <div className="flex flex-wrap gap-1" role="group" aria-label={t('Repeats')}>
            <Button variant={!monthly ? 'primary' : 'ghost'} size="sm" aria-pressed={!monthly}
              onClick={() => onChange({ kind: 'schedule', at: value.at, weekdays: [7] })}>{t('Every week')}</Button>
            <Button variant={monthly ? 'primary' : 'ghost'} size="sm" aria-pressed={monthly}
              onClick={() => onChange({ kind: 'schedule', at: value.at, month_days: [1] })}>{t('Every month')}</Button>
          </div>
          {monthly ? (
            // Days of the month (routines-dynamic-data D5): 31 does not fire in April; "Last" does.
            <div className="flex flex-wrap gap-1" role="group" aria-label={t('Days of the month')} data-month-days>
              {[...MONTH_DAYS, 'last' as const].map((d) => {
                const on = monthDays.includes(d)
                const next = on ? monthDays.filter((x) => x !== d) : [...monthDays, d]
                return (
                  <Button key={d} variant={on ? 'primary' : 'ghost'} size="sm" aria-pressed={on}
                    onClick={() => next.length && onChange({ ...value, month_days: next })}>{d === 'last' ? t('Last day') : d}</Button>
                )
              })}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1" role="group" aria-label={t('Days')}>
              {WEEKDAYS.map((d) => (
                <Button key={d} variant={days.includes(d) ? 'primary' : 'ghost'} size="sm" aria-pressed={days.includes(d)}
                  onClick={() => onChange({ ...value, weekdays: days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort() })}>{WEEKDAY_SHORT[d]}</Button>
              ))}
            </div>
          )}
        </>
      )}
    </>
  )
}

const DATE_PRED = ['', 'none', 'set', 'today', 'overdue', 'within'] as const
const DATE_PRED_LABEL = translatedMap<string>({ '': msg('Any'), none: msg('No date'), set: msg('Has a date'), today: msg('Today'), overdue: msg('Earlier'), within: msg('Within days') })

function DatePredicate({ label, value, overdue, onChange }: { label: string; value: RuleCondition['due']; overdue: boolean; onChange: (v: RuleCondition['due']) => void }) {
  const kind = value === undefined ? '' : typeof value === 'object' ? 'within' : value
  return (
    <>
      <span className={cellLabel} aria-hidden="true">{label}</span>
      <span className="flex min-w-0 items-center gap-2">
        <select className="ui-input min-w-0 flex-1" aria-label={label} value={kind} onChange={(e) => {
          const k = e.target.value
          onChange(k === '' ? undefined : k === 'within' ? { within_days: 3 } : (k as 'none'))
        }}>
          {DATE_PRED.filter((k) => overdue || (k !== 'today' && k !== 'overdue')).map((k) => <option key={k} value={k}>{DATE_PRED_LABEL[k]}</option>)}
        </select>
        {kind === 'within' && typeof value === 'object' && (
          <Input aria-label={t('Days')} className="w-20 shrink-0" type="number" min={0} max={365} value={value.within_days}
            onChange={(e) => onChange({ within_days: Math.max(0, Math.min(365, Number(e.target.value) || 0)) })} />
        )}
      </span>
    </>
  )
}

/**
 * The condition rows as one grid (routines-editor-polish): every name in the
 * first column in the same plain style, every control the full width of the
 * second, so the selects line up whatever their content.
 */
const conditionGrid = 'grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-x-3 gap-y-2'
const cellLabel = 'min-w-0 text-body text-default'

/** A list test's mode: any, one of (in), none of (not_in) or nothing set (none). */
type ListMode = '' | 'in' | 'not_in' | 'none'
type ListValue<T> = 'none' | { in: T[] } | { not_in: T[] } | undefined
const LIST_MODE_LABEL = translatedMap<string>({ '': msg('Any'), in: msg('Is'), not_in: msg('Is not') })

function modeOf<T>(v: ListValue<T>): ListMode {
  if (v === undefined) return ''
  if (v === 'none') return 'none'
  return listOf(v).not ? 'not_in' : 'in'
}

/**
 * One list test of the condition (routine-conditions D2, D3): a test (Any,
 * Is, Is not and, where the field can be empty, its "no …" word) beside the
 * chooser of what it names. Is and Is not keep the chosen ids when switched;
 * before anything is chosen the test waits on this device and writes nothing.
 */
function ListPredicate<T>({ label, value, noneLabel, extra, onChange, children }: {
  label: string; value: ListValue<T>; noneLabel?: string; extra?: Record<string, unknown>
  onChange: (v: ListValue<T>) => void; children: (ids: T[], set: (ids: T[]) => void) => ReactNode
}) {
  const [pending, setPending] = useState<ListMode>('')
  const stored = modeOf(value)
  const mode = stored === '' ? pending : stored
  const ids = value && value !== 'none' ? listOf(value).ids : []
  const write = (m: ListMode, list: T[]) => {
    if (m === '' || m === 'none') { setPending(''); onChange(m === 'none' ? 'none' : undefined); return }
    if (!list.length) { setPending(m); onChange(undefined); return }
    onChange({ [m]: list, ...extra } as ListValue<T>)
  }
  const chooser = mode === 'in' || mode === 'not_in'
  const modes: ListMode[] = noneLabel ? ['', 'in', 'not_in', 'none'] : ['', 'in', 'not_in']
  return (
    <>
      <span className={cellLabel} aria-hidden="true">{label}</span>
      <span className="flex min-w-0 flex-wrap items-center gap-2">
        <select className={`ui-input ${chooser ? 'w-28 shrink-0' : 'w-full'}`} aria-label={t('{field} test', { field: label })} value={mode} onChange={(e) => write(e.target.value as ListMode, ids)}>
          {modes.map((m) => <option key={m} value={m}>{m === 'none' ? noneLabel : LIST_MODE_LABEL[m]}</option>)}
        </select>
        {chooser && <span className="flex min-w-[8rem] flex-1">{children(ids, (list) => write(mode, list))}</span>}
      </span>
    </>
  )
}

const PRIORITY_CHOICES = ['1', '2', '3', '4', '1,2'] as const

/** Sets or clears one predicate of a condition. */
function withPredicate<K extends keyof RuleCondition>(c: RuleCondition, key: K, value: RuleCondition[K] | undefined): RuleCondition {
  const next = { ...c }
  if (value === undefined) delete next[key]
  else next[key] = value
  return next
}

/** The sections a section test offers: the condition's project's, else every one named with its project. */
function sectionChoices(names: Names, project: string): { id: string; label: string }[] {
  const live = names.sections.filter((s) => !s.deleted_at).sort((a, b) => a.position - b.position)
  if (project) return live.filter((s) => s.project_id === project).map((s) => ({ id: s.id, label: s.name || t('Untitled section') }))
  const byId = new Map(names.projects.map((p) => [p.id, p.name]))
  return live.filter((s) => byId.has(s.project_id)).map((s) => ({ id: s.id, label: `${byId.get(s.project_id)} › ${s.name || t('Untitled section')}` }))
}

/** The condition: every predicate set must hold. */
export function ConditionFields({ value, onChange, names, notes }: {
  value: RuleCondition; onChange: (v: RuleCondition) => void; names: Names
  /** A note trigger's condition: project and labels only (notes-in-routines D3). */
  notes?: boolean
}) {
  const set = <K extends keyof RuleCondition>(key: K, v: RuleCondition[K] | undefined) => onChange(withPredicate(value, key, v))
  const project = value.project && value.project !== 'none' && !listOf(value.project).not ? listOf(value.project).ids[0] ?? '' : ''
  const pick = (v: string, map: Record<string, RuleCondition[keyof RuleCondition] | undefined>) => map[v]
  return (
    <fieldset className="min-w-0" data-rule-condition>
      <legend className="mb-2 text-meta font-medium text-muted">{notes ? t('Only for notes that') : t('Only for tasks that')}</legend>
      <div className={conditionGrid}>
        <ListPredicate label={t('Project')} value={value.project} noneLabel={t('No project')} extra={{ descendants: true }} onChange={(v) => set('project', v)}>
          {(ids, pick) => (
            <ProjectPickerField label={t('Project')} projects={names.projects} value={ids[0] ?? null} inbox={false} noneLabel={t('Choose a project')} rankContext="rule.project"
              className="w-full" onChange={(id) => pick(id ? [id] : [])} />
          )}
        </ListPredicate>
        {!notes && <ListPredicate label={t('Section')} value={value.section} noneLabel={t('No section')} onChange={(v) => set('section', v)}>
          {(ids, pick) => (
            <select className="ui-input w-full" aria-label={t('Section')} value={ids[0] ?? ''} onChange={(e) => pick(e.target.value ? [e.target.value] : [])}>
              <option value="" disabled>{t('Choose a section')}</option>
              {sectionChoices(names, project).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          )}
        </ListPredicate>}
        <span className={`${cellLabel} self-start pt-2`} aria-hidden="true">{t('Have every label')}</span>
        <LabelsField title={t('Have every label')} titleHidden ids={value.labels?.all ?? []} labels={names.labels}
          onChange={(ids) => set('labels', ids.length || value.labels?.none?.length ? { ...value.labels, all: ids } : undefined)} />
        <span className={`${cellLabel} self-start pt-2`} aria-hidden="true">{t('Have none of the labels')}</span>
        <LabelsField title={t('Have none of the labels')} titleHidden ids={value.labels?.none ?? []} labels={names.labels}
          onChange={(ids) => set('labels', ids.length || value.labels?.all?.length ? { ...value.labels, none: ids } : undefined)} />
        {!notes && <>
        <ListPredicate label={t('Priority')} value={value.priority} onChange={(v) => set('priority', v as RuleCondition['priority'])}>
          {(ids, pick) => (
            <select className="ui-input w-full" aria-label={t('Priority')} value={ids.join(',')} onChange={(e) => pick(e.target.value ? e.target.value.split(',').map(Number) : [])}>
              <option value="" disabled>{t('Choose a priority')}</option>
              {PRIORITY_CHOICES.map((p) => <option key={p} value={p}>{p === '1,2' ? (customPriorityName(1) || customPriorityName(2) ? t('{first} or {second}', { first: priorityName(1), second: priorityName(2) }) : t('Priority 1 or 2')) : priorityName(Number(p))}</option>)}
            </select>
          )}
        </ListPredicate>
        <DatePredicate label={t('Date')} value={value.due} overdue onChange={(v) => set('due', v)} />
        <DatePredicate label={t('Deadline')} value={value.deadline} overdue={false} onChange={(v) => set('deadline', v as RuleCondition['deadline'])} />
        <label className="contents">
          <span className={cellLabel}>{t('Assignee')}</span>
          <select className="ui-input" value={value.assignee ?? ''} onChange={(e) => set('assignee', (e.target.value || undefined) as RuleCondition['assignee'])}>
            <option value="">{t('Any')}</option>
            <option value="me">{t('Assigned to me')}</option>
            <option value="none">{t('Unassigned')}</option>
            <option value="anyone">{t('Assigned to someone')}</option>
          </select>
        </label>
        <label className="contents">
          <span className={cellLabel}>{t('Blocked')}</span>
          <select className="ui-input" value={value.blocked === undefined ? '' : String(value.blocked)}
            onChange={(e) => set('blocked', pick(e.target.value, { true: true, false: false }) as boolean | undefined)}>
            <option value="">{t('Any')}</option>
            <option value="true">{t('Blocked')}</option>
            <option value="false">{t('Not blocked')}</option>
          </select>
        </label>
        {/* Stale tasks: no field changed in N days (routines-dynamic-data D5); empty for any. */}
        <label className="contents">
          <span className={cellLabel}>{t('Not changed for days')}</span>
          <Input type="number" min={1} max={365} placeholder={t('Any')} value={value.unchanged?.days ?? ''} data-rule-unchanged
            onChange={(e) => { const n = Math.round(Number(e.target.value)); set('unchanged', e.target.value && n >= 1 ? { days: Math.min(365, n) } : undefined) }} />
        </label>
        </>}
      </div>
    </fieldset>
  )
}

/** Sets or clears one key of the actions. */
function withAction<K extends keyof RuleActions>(a: RuleActions, key: K, value: RuleActions[K] | undefined): RuleActions {
  const next = { ...a }
  if (value === undefined || (Array.isArray(value) && value.length === 0)) delete next[key]
  else next[key] = value
  return next
}

/** The actions: the column rule's controls plus the automation keys. */
export function ActionFields({ value, onChange, names, encrypted, webhooks, sharedProjects, trash = false }: {
  value: RuleActions; onChange: (v: RuleActions) => void; names: Names; encrypted: boolean; webhooks: readonly Webhook[] | null; sharedProjects: Set<string>
  /** Offer Move to the Trash: a routine's Change tasks step (#3562), never an automation rule. */
  trash?: boolean
}) {
  const set = <K extends keyof RuleActions>(key: K, v: RuleActions[K] | undefined) => onChange(withAction(value, key, v))
  const projectId = value.section?.project_id ?? null
  const due = typeof value.due === 'string' ? value.due : undefined
  return (
    <fieldset className="space-y-2" data-rule-actions>
      <legend className="text-meta font-medium text-muted">{t('Then')}</legend>
      <label className={row}>
        <span>{t('Priority')}</span>
        <select className="ui-input w-44" value={value.priority ?? ''} onChange={(e) => set('priority', e.target.value ? (Number(e.target.value) as Priority) : undefined)}>
          <option value="">{t('Keep')}</option>
          {[1, 2, 3, 4].map((p) => <option key={p} value={p}>{priorityName(p)}</option>)}
        </select>
      </label>
      <Choice label={t('Date')} value={due} options={RULE_DUE} names={DUE_LABEL} onChange={(v) => set('due', v)} />
      <Choice label={t('Start')} value={value.start} options={RULE_START} names={START_LABEL} onChange={(v) => set('start', v)} />
      <label className={row}>
        <span>{t('Deadline')}</span>
        <select className="ui-input w-44" value={value.deadline === undefined ? '' : value.deadline === 'clear' ? 'clear' : String(value.deadline.in_days)}
          onChange={(e) => set('deadline', e.target.value === '' ? undefined : e.target.value === 'clear' ? 'clear' : { in_days: Number(e.target.value) })}>
          <option value="">{t('Keep')}</option>
          <option value="clear">{t('No deadline')}</option>
          {[1, 3, 7, 14, 30].map((n) => <option key={n} value={n}>{t('{n, plural, one {In # day} other {In # days}}', { n })}</option>)}
        </select>
      </label>
      <label className={row}>
        <span>{t('Assignee')}</span>
        <select className="ui-input w-44" value={value.assignee ?? ''} onChange={(e) => set('assignee', (e.target.value || undefined) as RuleActions['assignee'])}>
          <option value="">{t('Keep')}</option>
          <option value="me">{t('Assign to me')}</option>
          <option value="clear">{t('Unassign')}</option>
        </select>
      </label>
      <LabelsField title={t('Add labels')} ids={value.add_labels ?? []} labels={names.labels} onChange={(ids) => set('add_labels', ids)} />
      <LabelsField title={t('Remove labels')} ids={value.remove_labels ?? []} labels={names.labels} onChange={(ids) => set('remove_labels', ids)} />
      <div className={row}>
        <span>{t('Project')}</span>
        <ProjectPickerField label={t('Project')} projects={names.projects.filter((p) => !sharedProjects.has(p.id))} value={projectId} inbox={false} noneLabel={t('Keep')}
          rankContext="rule.project" className="w-44" onChange={(id) => set('section', id ? { project_id: id, section_id: null } : undefined)} />
      </div>
      {projectId ? <SectionSelect projectId={projectId} value={value.section?.section_id ?? null} sections={names.sections}
        onChange={(id) => set('section', { project_id: projectId, section_id: id })} />
        : <AnySectionSelect projects={names.projects.filter((p) => !sharedProjects.has(p.id))} sections={names.sections}
          onChange={(s) => set('section', s)} />}
      <Choice label={t('Status')} value={value.state} options={RULE_STATE} names={STATE_LABEL} onChange={(v) => set('state', v)} />
      {trash && <Switch label={t('Move to the Trash')} checked={!!value.trash} onChange={(on) => set('trash', on ? true : undefined)} />}
      <Field label={t('Comment')} description={encrypted ? t('Not available with end-to-end encryption: the server cannot encrypt a comment.') : t('Optional')}>
        <textarea className="ui-input min-h-16 w-full" maxLength={2000} disabled={encrypted} value={value.comment?.text ?? ''}
          onChange={(e) => set('comment', e.target.value ? { text: e.target.value } : undefined)} />
      </Field>
      <Switch label={t('Notify me')} checked={!!value.notify} onChange={(on) => set('notify', on ? true : undefined)} />
      <label className={row}>
        <span>{t('Webhook')}</span>
        <select className="ui-input w-44" value={value.webhook?.webhook_id ?? ''} disabled={!webhooks}
          onChange={(e) => set('webhook', e.target.value ? { webhook_id: e.target.value } : undefined)}>
          <option value="">{webhooks ? t('None') : t('Unavailable offline')}</option>
          {(webhooks ?? []).map((w) => <option key={w.id} value={w.id}>{w.url}</option>)}
        </select>
      </label>
    </fieldset>
  )
}
