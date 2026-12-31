// The pills over the add bar at the bottom (OpenSpec change bottom-bar, design D4): what
// barSuggestions offers for the line, after a pause in typing, and the people taken from
// them. A project, label or day is added to the line as its token, so the parser shows its
// chip; "with" and "waiting for" stay as pills and are written only when the task is added.
import { type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject, useEffect, useState } from 'react'
import { logicalToday } from '../../lib/dates'
import { useOpenTasks } from '../../lib/liveTasks'
import { currentLanguage, t } from '../../lib/i18n'
import type { PersonRef, ProjectRef } from '../../lib/nlp/attributes'
import type { LabelRef, QuickAddInput } from '../../lib/nlp/quickadd'
import { VOCABULARIES } from '../../lib/nlp/vocab'
import { hueFor, Icon, Kbd } from '../../ui'
import type { BarSuggestion } from './barSuggest'

/** The pause in typing before the pills change, in ms: they do not dance at each key. */
const PAUSE_MS = 380

type Taken = Extract<BarSuggestion, { kind: 'with' | 'waiting' }>

export function useBarSuggestions(opts: {
  on: boolean
  value: string
  /** The kinds of chip the line already has, joined with spaces. */
  chipKinds: string
  /** The project the line's chip names, or empty: the bar takes its colour (bar-project-tint D1). */
  projectId: string
  projects: readonly (ProjectRef & { name: string })[]
  labels: readonly LabelRef[]
  persons: readonly PersonRef[]
  /** The field, the line as it is now and how to change it: a token is added at the line's end. */
  input: RefObject<HTMLTextAreaElement | null>
  line: RefObject<string>
  setLine: (next: string) => void
}) {
  const { on, value, chipKinds, projectId, projects, labels, persons, input, line, setLine } = opts
  const tasks = useOpenTasks()
  function append(token: string) {
    const next = `${line.current.replace(/\s+$/, '')} ${token} `
    setLine(next)
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(next.length, next.length) })
  }
  const [shown, setShown] = useState<BarSuggestion[]>([])
  const [taken, setTaken] = useState<Taken[]>([])

  useEffect(() => {
    // Only a change: an empty list set again would render again, and the open tasks' list is new on every render.
    if (!on || !value.trim()) { setShown((x) => (x.length ? [] : x)); if (!value.trim()) setTaken((x) => (x.length ? [] : x)); return }
    let live = true
    // The suggestions load with the first pause in the bar, not with the page (web/bundle-budget.json).
    const timer = setTimeout(() => void import('./barSuggest').then(({ barSuggestions }) => {
      if (!live) return
      const language = currentLanguage().split('-')[0]
      const vocab = VOCABULARIES[language] ?? VOCABULARIES.en
      const kinds = new Set(chipKinds.split(' '))
      setShown(barSuggestions(value, {
        tasks, projects, labels, persons, language,
        has: { project: kinds.has('project'), labels: kinds.has('label') ? labels.map((l) => l.id) : [], due: kinds.has('due') || kinds.has('start') },
        weekdays: vocab.weekdays.map((w) => w[0]),
        today: { weekday: (new Date(`${logicalToday()}T12:00:00Z`).getUTCDay() + 6) % 7, word: Object.keys(vocab.dayWords).find((w) => vocab.dayWords[w] === 0) ?? 'today' },
        taken: taken.flatMap((x) => (x.person ? [x.person.id] : [])),
      }).filter((s) => !taken.some((x) => x.key === s.key)))
    }).catch(() => {}), PAUSE_MS) // offline before the chunk was cached: no pills
    return () => { live = false; clearTimeout(timer) }
  }, [on, value, chipKinds, projects, labels, persons, taken, tasks])

  function take(s: BarSuggestion) {
    if ('token' in s) append(s.token)
    else setTaken((list) => [...list.filter((x) => x.key !== s.key), s])
    setShown((list) => list.filter((x) => x.key !== s.key))
  }

  /** Tab takes the first pill when nothing else claims it. */
  function onKeyDown(e: KeyboardEvent): boolean {
    if (e.key !== 'Tab' || e.shiftKey || !shown.length) return false
    e.preventDefault()
    take(shown[0])
    return true
  }

  /** The task as the line gives it, with the people taken from the pills; clears them. */
  function apply<T extends QuickAddInput>(input: T): T {
    const withPerson = taken.find((x) => x.kind === 'with' && x.person)?.person
    const waiting = taken.find((x) => x.kind === 'waiting')
    setTaken([]); setShown([])
    const person = input.person_id ?? withPerson?.id ?? waiting?.person?.id
    return { ...input, ...(person ? { person_id: person } : {}), ...(waiting ? { waiting_on: waiting.name } : {}) }
  }

  const pills: ReactNode = on && (shown.length > 0 || taken.length > 0) ? (
    <div className="bar-pills" role="group" aria-label={t('Suggestions')} aria-live="polite" data-bar-suggestions>
      {taken.map((x) => (
        <span key={x.key} className="bar-pill" data-taken={x.kind}>
          <Icon name={x.kind === 'waiting' ? 'hourglass' : 'user-round'} size="xs" />
          {x.kind === 'waiting' ? t('Waiting on {name}', { name: x.name }) : t('With {name}', { name: x.name })}
          <button type="button" className="bar-pill-remove" aria-label={t('Remove {name}', { name: x.name })}
            onMouseDown={(e) => e.preventDefault()} onClick={() => setTaken((list) => list.filter((y) => y.key !== x.key))}><Icon name="x" size="xs" /></button>
        </span>
      ))}
      {shown.map((s, i) => (
        <button key={s.key} type="button" className="bar-pill" data-offer={s.kind} onMouseDown={(e) => e.preventDefault()} onClick={() => take(s)}>
          <Icon name={s.kind === 'project' ? 'folder' : s.kind === 'label' ? 'tag' : s.kind === 'day' ? 'calendar-days' : s.kind === 'waiting' ? 'hourglass' : 'user-round'} size="xs" />
          {s.kind === 'waiting' ? t('Waiting on {name}', { name: s.label }) : s.kind === 'with' ? t('With {name}', { name: s.label }) : s.label}
          {i === 0 && <Kbd hint only k="Tab" className="bar-pill-key" aria-hidden="true" />}
        </button>
      ))}
    </div>
  ) : null

  // The bar takes the tint of the project the line names, unless that colour reads as grey (bar-project-tint D1).
  const color = on && projectId ? (projects.find((p) => p.id === projectId) as { color?: string | null } | undefined)?.color : null
  const hue = color ? hueFor(color) : 'slate'
  const tint: CSSProperties | undefined = hue === 'slate' ? undefined : ({ '--bar-tint': `var(--ot-hue-${hue}-solid)` } as CSSProperties)

  return { pills, onKeyDown, apply, tint }
}
