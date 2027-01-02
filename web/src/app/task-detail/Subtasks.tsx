// The task's subtasks as a quiet checklist under a heading that carries the weight
// (sidebar-brand-and-row-grid D7): "Subtasks", "2 of 5" and the progress bar, then
// borderless 32 px rows with a 16 px checkbox, and the add field as the last row. On the
// task page the list keeps its bordered block (task-full-page D1) with the same rows.
// On a phone the count alone says the progress: no bar or percentage (phone-ease D5).
// With two subtasks or more the head has "One at a time" (subtask-flow): the task's
// subtasks are then offered in list order, each after the one before. Where the list
// has its add line, each open subtask has a handle that moves it (subtask-panel-order).
// An open subtask shows its do date and its labels after its title, in the list row's
// words and tones (subtask-row-facts, GitHub issue #2791).
// The heading also says what the subtasks at every depth are estimated at and what is
// left of it, when any of them has an estimate (subtask-estimate-total).
import { type FormEvent, type JSX, useMemo, useRef, useState } from 'react'
import { compareByPosition } from '../../lib/ordering'
import { createSubtask } from '../../lib/ops'
import { useLineTokens } from '../quickadd/lineTokens'
import type { Task } from '../../lib/types'
import { t } from '../../lib/i18n'
import { Icon, LabelChips, MoveHandle, ProgressRing, ReadAs, Switch, ToneText } from '../../ui'
import { describeDue, localDueOf, logicalToday } from '../../lib/dates'
import { useLabels } from '../../lib/localData'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { ladderTone } from '../rowTone'
import { progressMap, subtaskEstimate } from '../../lib/subtasks'
import { formatMinutes } from '../../lib/duration'
import { taskFlowOf } from '../../lib/flow'
import { useFlowView } from '../../lib/useFlow'
import { useLiveTasks } from '../../lib/liveTasks'
import { useToday } from '../useViews'
import { PRIORITY_RING } from '../../lib/priority'
import { flowUndoable } from '../../lib/undoActions'
import { showUndoToast } from '../bulk/toastStore'
import { addTasksUndoable, subtaskInputs } from '../../lib/pasteTasks'
import { showBulkToast } from '../bulk/toastStore'
import { usePasteOffer } from '../quickadd/PasteOffer'
import { LineField } from '../LineField'
import { useSubtaskOrder } from './subtaskOrder'

export interface SubtasksProps {
  task: Task
  items: Task[]
  progress: { done: number; total: number }
  readOnly: boolean
  /** The page's bordered block (head, rows, add line) instead of the panel's bare list. */
  boxed?: boolean
  /** The add line under the list (off in an expanded row, row-expand D3). */
  add?: boolean
  onToggle: (task: Task) => void
  onOpen?: (id: string) => void
}

const NO_IDS: ReadonlySet<string> = new Set()

export function Subtasks({ task, items, progress, readOnly, boxed = false, add = true, onToggle, onOpen }: SubtasksProps) {
  // 32 px rows (44 px on a coarse pointer), no border, no background of their own.
  const row = `group flex min-h-8 items-center gap-2 rounded-control pointer-coarse:min-h-11 hover:bg-sunken dark:hover:bg-raised ${boxed ? 'mx-1 px-2' : 'px-1'}`
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0
  const inOrder = taskFlowOf(task) === 'sequential'
  // Where subtasks are listed with their add line, in every mode: it is about what the page shows.
  const flow = add && items.length > 1 && (inOrder || !readOnly)
  // A subtask waiting in sequence (its parent's One at a time, or a parent or project step before it)
  // is dimmed and reads "After <step>", as in lists (project-flow).
  const all = useLiveTasks()
  const flowView = useFlowView(all, useToday())
  // A subtask with subtasks of its own shows their progress, as a row in a list does (#2940).
  const nested = useMemo(() => progressMap(all ?? []), [all])
  // What the subtasks at every depth are estimated at, and what is left (GitHub issue 3787).
  const estimate = useMemo(() => subtaskEstimate(task.id, all ?? []), [all, task.id])
  const labels = useLabels()
  const labelMap = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels])
  const dt = useDateTimeFormat()
  const today = logicalToday()
  // Two open subtasks or more can change places, where the task itself can still be worked on.
  const order = useSubtaskOrder(task, items)
  const movable = add && !readOnly && !task.completed_at && items.filter((c) => !c.completed_at).length > 1
  // Completed subtasks fold into one line under the open ones (#3805), so a long checklist keeps its open
  // items together. One ticked here stays in view until the task is shown again; nothing is stored.
  const [showDone, setShowDone] = useState(false)
  const [kept, setKept] = useState<ReadonlySet<string>>(() => new Set())
  const hiddenRow = (c: Task) => !showDone && !!c.completed_at && !kept.has(c.id)
  // Subtasks of subtasks (subtasks-every-depth D3): the ones unfolded here, for this task only, never stored.
  const [opened, setOpened] = useState<{ of: string; ids: ReadonlySet<string> }>({ of: task.id, ids: new Set() })
  const unfolded = opened.of === task.id ? opened.ids : NO_IDS
  const fold = (id: string) => setOpened(({ of, ids }) => {
    const next = new Set(of === task.id ? ids : [])
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return { of: task.id, ids: next }
  })
  const childrenOf = useMemo(() => {
    const out = new Map<string, Task[]>()
    for (const k of all ?? []) if (k.parent_id && !k.deleted_at) out.set(k.parent_id, [...(out.get(k.parent_id) ?? []), k])
    for (const list of out.values()) list.sort(compareByPosition)
    return out
  }, [all])
  const treeish = items.some((c) => (nested.get(c.id)?.total ?? 0) > 0)
  // Completed subtasks shown under an unfolded one count too: the line's Show brings them back.
  const shownDeeper = (c: Task): Task[] => !unfolded.has(c.id) || (!!c.completed_at && !kept.has(c.id)) ? [] : (childrenOf.get(c.id) ?? []).flatMap((k) => [k, ...shownDeeper(k)])
  const folded = showDone ? 0 : items.flatMap((c) => [c, ...shownDeeper(c)]).filter((c) => c.completed_at && !kept.has(c.id)).length
  const doneCount = items.filter((c) => c.completed_at).length
  const toggle = (c: Task) => {
    if (!c.completed_at) setKept((k) => new Set(k).add(c.id))
    onToggle(c)
  }
  const setInOrder = async (on: boolean) => {
    const r = await flowUndoable('task', task.id, on ? 'sequential' : '', on ? t('Subtasks one at a time') : t('Subtasks in any order'))
    if (r.entry) showUndoToast(r.label, r.entry.id)
  }
  // A subtask's own subtasks, at every depth, under it while it is unfolded (subtasks-every-depth D3).
  const deeper = (c: Task, depth: number): JSX.Element[] => !unfolded.has(c.id) || hiddenRow(c) ? [] :
    (childrenOf.get(c.id) ?? []).flatMap((k) => [line(k, depth), ...deeper(k, depth + 1)])
  const line = (c: Task, depth: number, i = -1): JSX.Element => {
    const after = c.completed_at ? null : flowView.waitsFor(c.id)
    const own = nested.get(c.id)
    const due = c.completed_at ? null : describeDue(c.due, today, undefined, dt.resolved)
    const chips = c.completed_at ? [] : (c.labels ?? []).flatMap((id) => labelMap.get(id) ?? [])
    return (
    <li key={c.id} ref={depth === 0 ? (el) => { order.rows.current[i] = el } : undefined} data-subtask-row={c.id} data-subtask-depth={depth || undefined}
      hidden={hiddenRow(c)} className={`${row}${order.dragging === c.id ? ' bg-sunken dark:bg-raised' : ''}`}
      style={depth ? { paddingInlineStart: `calc(${depth} * var(--subtask-step) + ${boxed ? '0.5rem' : '0.25rem'})` } : undefined}>
      {/* The fold of a subtask with subtasks of its own (subtasks-every-depth D3): folded each time the task is shown. */}
      {treeish && (own && own.total > 0
        ? <button type="button" aria-label={unfolded.has(c.id) ? t('Collapse subtasks') : t('Expand subtasks')} aria-expanded={unfolded.has(c.id)} onClick={() => fold(c.id)} data-subtask-fold
          className="-me-1 inline-flex size-4 shrink-0 items-center justify-center rounded-chip text-faint hover:text-muted pointer-coarse:size-8">
          <Icon name="chevron-right" size="xs" className={`transition-transform duration-(--duration-ui) ${unfolded.has(c.id) ? 'rotate-90' : ''}`} />
        </button>
        : <span className="-me-1 w-4 shrink-0 pointer-coarse:w-8" aria-hidden="true" />)}
      <button
        type="button"
        aria-label={c.completed_at ? t('Reopen {title}', { title: c.title }) : t('Complete {title}', { title: c.title })}
        aria-pressed={!!c.completed_at}
        onClick={() => toggle(c)}
        disabled={readOnly}
        className="touch-target inline-flex size-5 shrink-0 items-center justify-center rounded-full"
      >
        {/* The circle is a span: on a touch screen the button grows to 44 px, the circle stays 16 px. */}
        <span data-check-mark className={`flex h-4 w-4 items-center justify-center rounded-full border-2 ${c.completed_at ? 'border-accent bg-accent text-on-accent' : `${PRIORITY_RING[c.priority]} hover:bg-success-soft`}`}>
          {c.completed_at && <Icon name="check" size={10} />}
        </span>
      </button>
      <button type="button" className={`min-w-0 flex-1 truncate text-start text-body ${c.completed_at ? 'text-faint line-through' : after ? 'text-muted' : 'text-default'}`} onClick={() => onOpen?.(c.id)} data-waiting={after ? '' : undefined}>
        {c.title || <span className="italic text-faint">{t('Untitled')}</span>}
      </button>
      {chips.length > 0 && <span className="flex min-w-0 shrink items-center max-md:hidden" data-subtask-labels><LabelChips labels={chips} max={1} /></span>}
      {due && c.due && <ToneText tone={ladderTone(localDueOf(c.due).date, today)} icon="calendar-days" className="shrink-0" data-subtask-due="">{due.label}</ToneText>}
      {own && own.total > 0 && (
        <ToneText leading={<ProgressRing value={own.done / own.total} size={12} className="" />} className="shrink-0" data-subtask-children=""
          label={t('{done} of {total} subtasks completed', { done: own.done, total: own.total })}>
          {`${own.done}/${own.total}`}
        </ToneText>
      )}
      {after && (
        <ToneText icon="list-ordered" data-waits="" className="max-w-[45%] shrink" label={t('Waits for the previous step: {title}', { title: after })}>
          {t('After {title}', { title: after })}
        </ToneText>
      )}
      {/* Shown with the row under a mouse, always on a touch screen (hover-reveal). */}
      {movable && depth === 0 && !c.completed_at && <MoveHandle className="hover-reveal" data-drag-id="subtask" {...order.handle(c)} />}
    </li>
    )
  }
  return (
    <section aria-label={t('Subtasks')} data-subtasks className={boxed ? 'overflow-hidden rounded-card border border-default' : undefined}>
      {(items.length > 0 || boxed) && (
        // The switch sits beside the heading, never inside it, so the heading reads as its name and count.
        <div className={`flex min-h-8 items-center gap-2 text-meta ${boxed ? 'px-3' : 'px-1'}`} data-subtasks-head>
          <h3 className="flex items-baseline gap-2 whitespace-nowrap font-medium text-default">
            {t('Subtasks')}
            {items.length > 0 && <span className="font-normal tabular-nums text-faint" data-subtask-count>{t('{done} of {total}', progress)}</span>}
          </h3>
          {items.length > 0 && estimate && (
            <span className="min-w-0 truncate tabular-nums text-faint" data-subtask-estimate>
              {estimate.left > 0 && estimate.left < estimate.total
                ? t('{left} left of {total}', { left: formatMinutes(estimate.left), total: formatMinutes(estimate.total) })
                : t('{total} estimated', { total: formatMinutes(estimate.total) })}
            </span>
          )}
          {flow && (
            <span className="ms-auto" data-subtask-flow>
              <Switch checked={inOrder} onChange={(on) => { void setInOrder(on) }} label={t('One at a time')} disabled={readOnly} />
            </span>
          )}
          {items.length > 0 && (
            <span className={`${flow ? 'ms-2 ' : 'ms-auto '}h-1 w-16 overflow-hidden rounded-full bg-sunken max-md:hidden`} aria-hidden="true" data-subtask-progress>
              <span className="block h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
            </span>
          )}
          {/* The share as a percentage after the bar (task-progress D3), in a fixed width so the bar never moves. */}
          {items.length > 0 && <span className="w-9 shrink-0 text-end tabular-nums text-faint max-md:hidden" data-subtask-percent><ReadAs label={t('{n}% done', { n: pct })}>{`${pct}%`}</ReadAs></span>}
        </div>
      )}
      <ul className={`empty:hidden [--subtask-step:1.25rem] pointer-coarse:[--subtask-step:2.5rem] ${boxed ? 'pb-1' : ''}`} aria-label={t('Subtasks')} {...order.listProps}>
        {order.list.flatMap((c, i) => [line(c, 0, i), ...deeper(c, 1)])}
      </ul>
      {(folded > 0 || (showDone && doneCount > 0)) && (
        <p className={`flex min-h-8 items-center gap-2 text-meta text-muted ${boxed ? 'px-3' : 'px-1'}`} data-subtasks-done>
          {folded > 0 && <span className="tabular-nums">{t('{n} completed', { n: folded })}</span>}
          <button type="button" onClick={() => { setShowDone(!showDone); setKept(new Set()) }} aria-expanded={showDone}
            className="rounded-chip text-default underline decoration-(--ot-line-strong) underline-offset-3 hover:decoration-current">
            {showDone ? t('Hide completed') : t('Show')}
          </button>
        </p>
      )}
      <span role="status" aria-live="polite" className="sr-only">{order.announce}</span>
      {!readOnly && add && <div className={boxed ? 'border-t border-soft px-2' : undefined}><AddSubtask parent={task} /></div>}
    </section>
  )
}

/** "Add subtask" field: creates on Enter and stays focused for the next entry; a long title wraps (LineField). */
export function AddSubtask({ parent }: { parent: Task }) {
  const [value, setValue] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)
  // Read as quick add reads a line, in the parent's project (subtask-line-tokens).
  const tokens = useLineTokens({ field: ref, value, onValue: setValue, projectId: parent.project_id, projectFixed: t('A subtask stays in its parent’s project') })
  async function submit(e: FormEvent) {
    e.preventDefault()
    const input = await tokens.take()
    if (!input) return
    setValue('')
    await createSubtask(parent.id, input)
    ref.current?.focus()
  }
  // A pasted list (paste-to-tasks D7): one subtask per line, unparsed, in one batch with one Undo.
  const paste = usePasteOffer({
    field: ref,
    kind: 'subtasks',
    onConfirm: async (lines) => {
      const added = await addTasksUndoable(subtaskInputs(parent, lines), { subtasks: true })
      showBulkToast(added.label, added.undoId)
      ref.current?.focus()
    },
    onPasteAsLine: (text) => { tokens.change(text); ref.current?.focus() },
  })
  return (
    // The plus keeps to the field's first line when the title wraps: its box is one line of
    // the field (28 px; 44 px on a touch screen, where a field is at least 44 px tall and
    // its padding keeps one line in the middle, as the one-line input had it).
    <form onSubmit={(e) => void submit(e)} className="flex min-h-8 items-start gap-2 px-1 py-0.5 pointer-coarse:min-h-11 pointer-coarse:py-0" data-add-subtask>
      <span className="flex h-7 w-5 shrink-0 items-center justify-center text-faint pointer-coarse:h-11"><Icon name="plus" size="xs" /></span>
      <span className="relative min-w-0 flex-1">
        <LineField
          ref={ref}
          className="rounded-chip bg-transparent py-1 text-body text-default placeholder:text-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-focus/30 pointer-coarse:py-3"
          placeholder={t('Add a subtask')}
          aria-label={t('Add subtask')}
          value={value}
          onValue={tokens.change}
          {...tokens.field}
          onPaste={paste.onPaste}
          onKeyDown={(e) => { if (tokens.keys(e)) return; if (e.key === 'Escape') e.currentTarget.blur() }}
        />
        {tokens.list}
        {tokens.preview}
      </span>
      {paste.offer}
    </form>
  )
}
