// The facts column of the task page (OpenSpec changes task-full-page, design D1, and
// task-facts-set-only): the facts the task has, as labelled rows in up to four groups
// (schedule, details, labels, project), in the list row's words, and one Add menu for
// the rest, so the column lists what is set (interface guide rule 3). Every row opens
// the same popover editor as the panel's facet parts (Facets.tsx), anchored to the
// row, and writes the same operation; a fact picked from Add shows its row while its
// editor is open.
import type { ReactNode } from 'react'
import { t } from '../../lib/i18n'
import { Icon } from '../../ui'
import { LabelChip } from '../LabelPicker'
import { LocationPreview } from '../locations/LocationPreview'
import { AddFactMenu } from './AddFactMenu'
import { PartEditor, type PropertiesProps } from './Facets'
import { type Fact, useTaskFacts } from './useTaskFacts'
import { RotationLine } from './RotationLine'
import { EventLine } from './EventLine'
import { WithLine } from './WithLine'
import { TimeBlocksLine } from './TimeBlocksLine'

export function TaskFacts({ attachTo, ...props }: PropertiesProps & { attachTo?: string }) {
  const { task, readOnly, userId } = props
  const { m, pe, parts, schedule, details, where, shownLocation, shows, labelsShown, offers, add, ordered } = useTaskFacts(props)
  const row = (f: Fact) => {
    const fixed = readOnly || f.fixed || (f.id === 'origin' && parts.get('origin')?.fixed)
    const content = f.value ?? f.empty
    const cls = `flex min-h-8 min-w-0 items-center gap-2 rounded-control px-1.5 text-start text-body ${f.value === null ? 'text-faint' : f.tone ?? 'text-default'}`
    return (
      <div key={f.id} className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2" data-fact={f.id}>
        <span className="truncate text-meta text-muted">{f.label}</span>
        {fixed ? (
          <span className={cls} data-part={f.id}><Icon name={f.icon} size="sm" className="shrink-0 text-faint" /><span className="min-w-0 truncate">{content}</span></span>
        ) : (
          <button type="button" ref={(el) => pe.partRef(f.id, el)} data-part={f.id}
            aria-expanded={f.id === 'origin' ? undefined : pe.open === f.id} aria-haspopup={f.id === 'origin' ? undefined : 'dialog'}
            className={`${cls} hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus ${pe.open === f.id ? 'bg-hover' : ''}`}
            onClick={() => pe.activate(f.id)}>
            <Icon name={f.icon} size="sm" className="shrink-0 text-faint" />
            {/* The fact's name is read first; the visible text stays part of the name (label-content-name-match). */}
            <span className="sr-only">{`${f.label}: `}</span>
            <span className="min-w-0 truncate">{content}</span>
          </button>
        )}
      </div>
    )
  }
  const editor = !readOnly && pe.open && (
    <PartEditor id={pe.open} props={props} m={m} anchor={pe.anchor} segment={pe.segment} onSegment={pe.setSegment} onClose={pe.close} />
  )

  // No group headings: every row names its fact, and the groups are set apart by space alone.
  const group = (name: string, id: string, body: ReactNode) => (
    <section aria-label={name} data-fact-group={id} className="space-y-0.5">{body}</section>
  )
  const scheduled = schedule.filter(shows), detailed = details.filter(shows), placed = where.filter(shows)
  const labelRow = (
    <div key="labels" className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2" data-fact="labels">
      <span className="truncate text-meta text-muted">{t('Labels')}</span>
      {readOnly ? (
        <span className="flex min-h-8 min-w-0 flex-wrap items-center gap-1 px-1.5">{m.labels.map((l) => <LabelChip key={l.id} label={l} />)}</span>
      ) : (
        <button type="button" ref={(el) => pe.partRef('labels', el)} data-part="labels" aria-haspopup="dialog" aria-expanded={pe.open === 'labels'}
          className={`flex min-h-8 min-w-0 flex-wrap items-center gap-1 rounded-control px-1.5 text-start text-body hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus ${pe.open === 'labels' ? 'bg-hover' : ''}`}
          onClick={() => pe.activate('labels')}>
          <span className="sr-only">{`${t('Labels')}: `}</span>
          {m.labels.length ? m.labels.map((l) => <LabelChip key={l.id} label={l} />) : <span className="text-faint">{t('Add labels')}</span>}
        </button>
      )}
    </div>
  )

  return (
    <section ref={m.section} aria-label={t('Properties')} className="space-y-4" data-facts>
      {/* The person's layout (task-fields D4): one group in their order. */}
      {ordered && group(t('Fields'), 'layout', <>{ordered.map((f) => (f === 'labels' ? labelRow : withTurns(row, (n) => <RotationLine key={n} as="div" className="ps-[7rem]" task={task} userId={userId} />)(f)))}<EventLine task={task} readOnly={readOnly} className="ps-[7rem]" /><TimeBlocksLine task={task} readOnly={readOnly} className="ps-1.5" /><LocationPreview shown={shownLocation} /></>)}
      {!ordered && (scheduled.length > 0 || task.event_link) && group(t('Schedule'), 'schedule', <>{scheduled.map(row)}<EventLine task={task} readOnly={readOnly} className="ps-[7rem]" />{scheduled.length > 0 && <TimeBlocksLine task={task} readOnly={readOnly} className="ps-1.5" />}</>)}
      {!ordered && (detailed.length > 0 || shownLocation) && group(t('Details'), 'details', <>{detailed.map(withTurns(row, (n) => <RotationLine key={n} as="div" className="ps-[7rem]" task={task} userId={userId} />))}<LocationPreview shown={shownLocation} /></>)}
      {!ordered && labelsShown && group(t('Labels'), 'labels', labelRow)}
      {!ordered && placed.length > 0 && group(t('Project'), 'where', placed.map(row))}
      <WithLine task={task} readOnly={readOnly} labelled />
      {!readOnly && <div className="-ms-1.5"><AddFactMenu groups={offers} onPick={add} attachTo={attachTo} customise /></div>}
      {editor}
    </section>
  )
}

/** A fact row renderer that adds the "Takes turns" line under the assignee (chore-rotation D5). */
function withTurns<F extends { id: string }>(render: (f: F) => ReactNode, line: (key: string) => ReactNode): (f: F) => ReactNode {
  return (f) => (f.id === 'assignee' ? [render(f), line('assignee-turns')] : render(f))
}
