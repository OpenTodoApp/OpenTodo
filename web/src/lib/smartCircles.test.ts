import { describe, expect, it } from 'vitest'
import { OP_DEFAULTS } from '../generated/opSchema'
import { nothingOpen, type OpenWith } from './persons'
import vectors from './persons.vectors.json'
import { membersOf } from './smartCircles'
import { liveCircles } from './touch'
import type { Circle, Person, Task } from './types'

type Row = Record<string, unknown>
const { today, circles, people, open, cases } = vectors.smart
const circle = (c: Row) => ({ ...OP_DEFAULTS.circle, _clock: {}, ...c }) as unknown as Circle
const rows = (people as Row[]).map((p) => ({ ...OP_DEFAULTS.person, _clock: {}, ...p }) as unknown as Person)
const around = {
  circles: liveCircles((circles as Row[]).map(circle)), today,
  open: new Map(Object.entries(open).map(([id, role]) => [id, { ...nothingOpen(), [role]: [{} as Task] } as OpenWith])),
}

describe('who a rule finds (people-smart D1)', () => {
  it.each(cases)('$name', ({ rule, in: want }) => {
    expect(membersOf(circle({ id: 'x', rule: JSON.stringify(rule) }), rows, around).map((p) => p.id)).toEqual(want)
  })
  it('finds nobody by a rule that cannot be read', () => {
    expect(membersOf(circle({ id: 'friends', rule: 'enc:v1:AAAA' }), rows, around)).toEqual([])
  })
})
