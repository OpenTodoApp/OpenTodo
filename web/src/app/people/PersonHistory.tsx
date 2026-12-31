// The days in touch with a person (OpenSpec change people-history D2, drawing B): a group under
// the open tasks, the newest first. A line opens what it says; the page's Add has another day (person-page D2).
import { useMemo, useState } from 'react'
import { agoWords } from '../../lib/ago'
import { formatDate } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { usePersonTouchRows } from '../../lib/localData'
import { readable } from '../../lib/peopleMerge'
import { removeLine, saveLine } from '../../lib/personActions'
import { historyOf, type Line } from '../../lib/personHistory'
import { heardDays } from '../../lib/touch'
import type { Person } from '../../lib/types'
import type { UndoableResult } from '../../lib/undoActions'
import { Button, Icon, ListGroupHeader, type IconName } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { useToday } from '../useViews'
import { LineForm } from './LineForm'
import { howWords } from './words'

/** Lines before Show all. */
const SHORT = 5
const ICON: Record<string, IconName> = { met: 'users', call: 'phone', message: 'message-circle' }

const run = (p: Promise<UndoableResult>) => act(p.then((r) => { if (r.entry) showUndoToast(r.label, r.entry.id) }))

function Row({ line, today, onOpen }: { line: Line; today: string; onOpen?: () => void }) {
  const days = heardDays({ heard_on: line.on }, today)!
  const how = howWords(line.how)
  return (
    <li>
      <button type="button" data-person-line={line.id} disabled={!onOpen} onClick={onOpen}
        className="mx-2 flex min-h-10 w-[calc(100%-1rem)] min-w-0 items-start gap-2 rounded-control ps-(--row-lead) max-md:ps-1 py-2 pe-2 text-start text-body hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus pointer-coarse:min-h-12">
        <span className="flex h-lh w-5 shrink-0 items-center justify-center"><Icon name={ICON[line.how] ?? 'check'} size="sm" className="text-faint" label={line.what && how ? how : undefined} /></span>
        <span className="user-text min-w-0 flex-1 text-default">{line.what || how || t('In touch')}</span>
        <span className="shrink-0 text-meta leading-(--text-body--line-height) text-muted">{days >= 0 && days < 2 ? agoWords(days) : formatDate(line.on, 'compact')}</span>
      </button>
    </li>
  )
}

/** `part`: on a phone it is a part of the page the segments name, so it has no heading of its own there. */
export function PersonHistory({ person, part }: { person: Person; part?: boolean }) {
  const rows = usePersonTouchRows(person.id)
  const today = useToday()
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<Line | null>(null)
  const lines = useMemo(() => (rows ? historyOf(person, rows) : []), [person, rows])
  const may = readable(person)
  // On a phone it is a part of the page of its own, so it says that it is empty.
  if (!lines.length) return part ? <p className="py-4 text-body text-muted @3xl:hidden" data-person-history-empty>{t('No days in touch yet.')}</p> : null
  const shown = all ? lines : lines.slice(0, SHORT)
  return (
    <section className="mb-4" aria-label={t('History')} data-person-history>
      <ListGroupHeader title={t('History')} bar={!!part} className={part ? 'max-md:hidden' : ''} />
      <div className="max-md:overflow-hidden max-md:rounded-phone-card max-md:bg-surface max-md:dark:bg-raised">
      {shown.length > 0 && <ul>{shown.map((l) => <Row key={l.id} line={l} today={today} onOpen={may ? () => setOpen(l) : undefined} />)}</ul>}
      {lines.length > SHORT && <Button size="sm" variant="ghost" className="ms-[calc(var(--row-lead)+1.625rem)] max-md:ms-7.5 text-muted" onClick={() => setAll(!all)}>{all ? t('Show less') : t('Show all ({n})', { n: lines.length })}</Button>}
      </div>
      {open && <LineForm people={[person]} line={open} onClose={() => setOpen(null)}
        onSave={(line) => run(saveLine(person, open, line))} onRemove={() => run(removeLine(person, open.id))} />}
    </section>
  )
}
