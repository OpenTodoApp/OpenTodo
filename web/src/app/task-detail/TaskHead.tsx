// The parts of the task's head shared by the docked panel and the task page
// (task-full-page D5): the complete control and the editable title, the "Link copied"
// and "Published" marks, the links to the parent and the recurring task, and the
// viewer's note.
import type { Project } from '../../lib/types'
import { t } from '../../lib/i18n'
import { Button, Icon, Tooltip } from '../../ui'
import { TitleField } from '../TitleField'
import { Suspense } from 'react'
import { lazy } from '../../lib/lazy'

// The scope control and the occurrence's actions load with the first repeating task opened.
const OccurrenceScope = lazy(() => import('./OccurrenceScope'))
import type { TaskDetailModel } from './useTaskDetail'

import { PRIORITY_RING } from '../../lib/priority'

/**
 * The checkbox and the title; `page` sets the title at the page's size and wraps it freely.
 * The panel's title is one step smaller than the page's (sidebar-brand-and-row-grid D5), and
 * the checkbox stands in a box of the title's first line, so it is centred on that line
 * however many lines the title takes. On touch its 44 px target starts at the top of that
 * line and reaches down beside the title, so it never lies under the bar above the page
 * (phone-task-page-targets); the circle stays on the first line.
 */
export function TaskHead({ m, readOnly, completeLocked = readOnly, projects, size }: { m: TaskDetailModel; readOnly: boolean; completeLocked?: boolean; projects: Project[]; size: 'panel' | 'page' }) {
  const { task } = m
  if (!task) return null
  const done = !!task.completed_at
  // Won't do (wont-do D4): a dash, and a faint title without a strike.
  const wontDo = done && !!task.skipped
  const page = size === 'page'
  return (
    <>
      <span className={`flex shrink-0 items-center self-start pointer-coarse:items-start ${page ? 'h-(--text-h1--line-height)' : 'h-(--text-title--line-height)'}`} data-panel-check>
        <button type="button" aria-label={wontDo ? t("Reopen task, marked Won't do") : done ? t('Reopen task') : t('Complete task')} aria-pressed={done} disabled={completeLocked} onClick={() => m.toggle(task)} data-panel-complete
          className="touch-target inline-flex shrink-0 items-center justify-center rounded-full pointer-coarse:items-start pointer-fine:-m-0.5 pointer-fine:size-6">
          <span className={`flex items-center ${page ? 'pointer-coarse:h-(--text-h1--line-height)' : 'pointer-coarse:h-(--text-title--line-height)'}`}>
            <span className={`flex size-[18px] items-center justify-center rounded-full border-2 transition ${done ? 'border-accent bg-accent text-on-accent' : `${PRIORITY_RING[task.priority] ?? 'border-p4'} hover:bg-success-soft`}`}>
              {done && <Icon name={wontDo ? 'minus' : 'check'} size="xs" />}
            </span>
          </span>
        </button>
      </span>
      {/* The title grows with its text, up to eight lines (issue 859); Enter commits. */}
      <TitleField multiline title={task.title} due={task.due} value={m.title} onChange={m.setTitle} onCommit={m.commitTitle}
        projects={projects} labels={m.labelList} readOnly={readOnly} fieldRef={m.titleField}
        className={`block w-full resize-none overflow-hidden rounded-control bg-transparent font-semibold text-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-focus/30 ${page ? 'text-h1' : 'text-title'} ${wontDo ? 'text-faint' : done ? 'text-faint line-through' : ''}`}
        ariaLabel={t('Title')} placeholder={t('Untitled')} dataAttrs={{ 'data-task-title': true }} />
      {m.copied && <span role="status" className="text-meta text-muted">{t('Link copied')}</span>}
      {m.pageStatus && (
        <Tooltip label={t('This task has a page anyone with its link can open')}>
          <Button variant="ghost" size="sm" className="shrink-0 gap-1 text-meta" onClick={() => m.setPageDialog(true)} data-page-marker>
            <Icon name="globe" size="xs" />{t('Published')}
          </Button>
        </Tooltip>
      )}
    </>
  )
}

/** The scope of a repeating task's panel, and the links to the parent task and to the recurring task of an occurrence. */
/** `parentLine={false}` on a task page, where the breadcrumb (or the phone's menu) opens the parent and its fact row changes it. */
export function TaskRelations({ m, onOpen, readOnly = false, parentLine = true }: { m: TaskDetailModel; onOpen?: (id: string) => void; readOnly?: boolean; parentLine?: boolean }) {
  const { task, series } = m
  const parent = parentLine ? m.parent : null
  if (!task) return null
  const repeats = !!task.recurrence || !!task.series_id
  if (!parent && !series && !repeats) return null
  return (
    <>
      {/* This occurrence or All occurrences (series-exceptions D5). */}
      {repeats && <Suspense fallback={null}><OccurrenceScope m={m} readOnly={readOnly} /></Suspense>}
      {parent && (
        <Tooltip label={t('Open parent task')}>
          <button type="button" className="flex items-center gap-1 text-meta text-faint hover:text-default" onClick={() => onOpen?.(parent.id)}>
            <Icon name="corner-down-right" />{parent.title || t('Untitled')}
            {parent.deleted_at ? ` ${t('(deleted)')}` : parent.completed_at && !task.completed_at ? ` ${t('(completed)')}` : ''}
          </button>
        </Tooltip>
      )}
      {series && (
        <Tooltip label={t('Open the recurring task')}>
          <button type="button" className="flex items-center gap-1 text-meta text-faint hover:text-default" onClick={() => onOpen?.(series.id)}>
            <Icon name="repeat" />{task.completed_at ? t('Completed occurrence of {title}', { title: series.title || t('Untitled') }) : t('Single occurrence of {title}', { title: series.title || t('Untitled') })}{series.deleted_at ? ` ${t('(deleted)')}` : ''}
          </button>
        </Tooltip>
      )}
    </>
  )
}

/** The viewer's note under the header (web-app "Task panel in viewer mode"). */
export function ReadOnlyNote() {
  return (
    <p role="note" className="border-b border-default bg-sunken px-4 py-2 text-meta text-muted">
      {t('Read-only: you are a viewer of this shared project. You can still comment.')}
    </p>
  )
}
