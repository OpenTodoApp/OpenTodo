// After an import, one person at a time into a circle (OpenSpec change people-in-bulk, design D2):
// a tap on a circle puts them in it and brings the next.
import { useRef, useState } from 'react'
import { setInCircle } from '../../lib/circleActions'
import { t } from '../../lib/i18n'
import { waysOf } from '../../lib/persons'
import { isSmart, type Around } from '../../lib/smartCircles'
import { inCircle } from '../../lib/touch'
import type { Circle, Person } from '../../lib/types'
import { Button, Dialog, hueFor, Icon } from '../../ui'
import { act } from '../actionError'
import { CircleForm } from './CircleForm'
import { Rhythm } from './InTouch'
import { PersonFace } from './PersonFace'
import { everyWords } from './words'

export function FirstCircles({ ids, people, around, onClose }: {
  /** Who was added, in the order they are asked about. */
  ids: readonly string[]
  people: readonly Person[]
  around: Around
  /** `changed`: somebody was given a circle or a rhythm. */
  onClose: (changed: boolean) => void
}) {
  const [at, setAt] = useState(0)
  const [making, setMaking] = useState(false)
  /** The circle each was given here: a second thought replaces it. */
  const given = useRef(new Map<string, string>())
  const byId = new Map(people.map((p) => [p.id, p]))
  // Undo or another device can take one away meanwhile.
  const asked = ids.flatMap((id) => byId.get(id) ?? [])
  const person = asked[Math.min(at, asked.length - 1)]
  const close = () => onClose(given.current.size > 0 || asked.some((p) => p.every != null))
  if (!person) return null
  const next = () => (at + 1 < asked.length ? setAt(at + 1) : close())
  const put = (circle: Circle) => {
    const before = given.current.get(person.id)
    const on = !inCircle(person, circle)
    if (on) given.current.set(person.id, circle.id)
    act(setInCircle(person, circle, on, on ? before : undefined))
    if (on) next()
  }
  const chosen = around.circles.filter((c) => !isSmart(c))
  const placed = chosen.some((c) => inCircle(person, c))
  const way = waysOf(person).find((w) => w.kind === 'email' || w.kind === 'phone')?.value
  return (
    <Dialog title={<><span className="text-strong">{t('Circles')}</span> <span className="ms-1 font-normal tabular-nums text-muted">{t('{n} of {total}', { n: Math.min(at, asked.length - 1) + 1, total: asked.length })}</span></>} size="md" dismissable={false} onClose={close} testId="first-circles">
      <div className="flex min-h-[calc(100dvh-6rem-var(--safe-top)-var(--safe-bottom))] flex-col sm:min-h-[34rem]">
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-6 text-center" aria-live="polite">
          <PersonFace person={person} size="hero" />
          <div className="w-full">
            <p className="user-text line-clamp-2 text-display text-strong" data-first-person={person.id}>{person.name}</p>
            <p className="user-text min-h-lh truncate text-body text-muted">{way}</p>
          </div>
        </div>
        <div role="group" aria-label={t('Circles')} className="grid grid-cols-2 gap-3">
          {chosen.map((c) => (
            <button key={c.id} type="button" data-hue={hueFor(c.color)} data-first-circle={c.id} aria-pressed={inCircle(person, c)} onClick={() => put(c)}
              className="flex min-h-20! min-w-0 flex-col justify-center rounded-card bg-hue-soft px-4 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
              <span className="flex w-full items-center gap-2"><span className="user-text min-w-0 flex-1 truncate text-h3 text-strong">{c.name}</span>{inCircle(person, c) && <Icon name="check" className="shrink-0 text-hue" />}</span>
              {!!c.every && <span className="text-meta text-hue">{everyWords(c.every)}</span>}
            </button>
          ))}
          <button type="button" onClick={() => setMaking(true)} data-first-new
            className="flex min-h-20! items-center gap-2 rounded-card border border-dashed border-strong px-4 text-start text-body text-default hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"><Icon name="plus" />{t('New circle')}</button>
        </div>
        <div className="flex items-center justify-between gap-2 pt-4">
          <Button variant="ghost" disabled={at === 0} onClick={() => setAt(at - 1)}>{t('Back')}</Button>
          <span className="text-body text-muted" key={person.id}><Rhythm person={person} circles={around.circles} today={around.today} /></span>
          <Button onClick={next} data-first-skip>{placed ? t('Next') : t('Skip')}</Button>
        </div>
      </div>
      {making && <CircleForm circle={null} around={around} people={people} first={[person.id]} brief onClose={() => setMaking(false)} onSaved={(id) => { given.current.set(person.id, id); next() }} />}
    </Dialog>
  )
}
