import { describe, expect, it } from 'vitest'
import { dayTouchId, historyOf, lineChanges, noLineChanges } from './personHistory'
import vectors from './persons.vectors.json'
import type { Change } from './ops'
import type { PersonTouch } from './types'

const { rows, cases, plans } = vectors.history
const touches = rows as unknown as PersonTouch[]

/** The rows after the changes. */
function applied(changes: readonly Change[]): PersonTouch[] {
  const byId = new Map(touches.map((r) => [r.id, r]))
  for (const c of changes) if (c.entity === 'person_touch') byId.set(c.entityId, { ...byId.get(c.entityId), id: c.entityId, ...c.patch } as PersonTouch)
  return [...byId.values()]
}

// Shared with internal/persons/history_test.go.
describe('the days in touch with a person (people-history D1, D2)', () => {
  it.each(cases)('$name', ({ heard_on, lines }) => {
    expect(historyOf({ id: 'a', heard_on }, touches).map((l) => [l.bare ? '' : l.id, l.on])).toEqual(lines)
  })

  it.each(plans)('$name', (c) => {
    const person = { id: 'a', heard_on: c.heard_on }
    const changes = c.line ? lineChanges(person, touches, c.line, 99) : noLineChanges(person, touches, c.remove || dayTouchId('a', c.heard_on), 99)
    const heard = changes.find((x) => x.entity === 'person')?.patch as { heard_on: string } | undefined
    expect(heard?.heard_on ?? c.heard_on).toBe(c.heard)
    expect(historyOf({ id: 'a', heard_on: c.heard }, applied(changes)).map((l) => [l.on, l.how, l.what])).toEqual(c.lines)
  })
})
