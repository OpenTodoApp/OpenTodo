import { describe, expect, it } from 'vitest'
import { OP_DEFAULTS } from '../generated/opSchema'
import { around, orbit, phoneOrbit, RINGS } from './orbit'
import type { Circle, Person } from './types'

const today = '2026-12-28'
const circle = (id: string, every: number) => ({ ...OP_DEFAULTS.circle, _clock: {}, id, name: id, every }) as unknown as Circle
const person = (id: string, circle_ids: string[], heard_on: string | null = null) => ({ ...OP_DEFAULTS.person, _clock: {}, id, name: id, circle_ids, heard_on, created_at: Date.parse('2026-12-01') }) as unknown as Person
const circles = [circle('week', 7), circle('month', 30), circle('season', 90), circle('year', 365), circle('none', 0)]
const room = { face: 74, label: 110 }
const crowd = (n: number, id = 'month') => Array.from({ length: n }, (_, i) => person(`p${String(i).padStart(3, '0')}`, [id], `2026-1${i % 3}-1${i % 9}`))
const stars = (people: Person[], r = room) => orbit(around(people, circles, today), circles, r)
const out = (s: { x: number; y: number }) => Math.hypot(s.x - 500, s.y - 500)

describe('orbit (people-orbit D2)', () => {
  it('has nobody without a rhythm', () => {
    expect(stars([])).toEqual([])
    expect(stars([person('a', []), person('b', ['none'])])).toEqual([])
  })

  it('puts each on the ring of the shortest rhythm, the longest over it first', () => {
    const all = around([person('mum', ['week', 'year'], '2026-12-25'), person('lena', ['year'], '2024-01-01'), person('new', ['month'])], circles, today)
    expect(all.map((a) => [a.person.id, a.heard, a.away])).toEqual([['lena', true, 2], ['new', false, 0.9], ['mum', true, 3 / 7]])
    const at = Object.fromEntries(orbit(all, circles, room).map((s) => [s.person.id, s]))
    expect([at.mum.ring, at.new.ring, at.lena.ring]).toEqual(['weeks', 'month', 'year'])
  })

  it('drifts out, never as far as the next ring, and stays in the same direction', () => {
    const others = crowd(5)
    const near = stars([person('x', ['month'], today), ...others]).find((s) => s.person.id === 'x')!
    const far = stars([person('x', ['month'], '2020-01-01'), ...others]).find((s) => s.person.id === 'x')!
    expect(out(far)).toBeGreaterThan(out(near))
    expect(out(far)).toBeLessThan(RINGS[2].radius)
    expect(Math.atan2(far.y - 500, far.x - 500)).toBeCloseTo(Math.atan2(near.y - 500, near.x - 500))
  })

  it('spreads a few people around the user instead of on one side', () => {
    const angles = stars([...crowd(2, 'week'), ...crowd(2, 'month').map((p) => ({ ...p, id: `m${p.id}` }))]).map((s) => Math.atan2(s.y - 500, s.x - 500)).sort((a, b) => a - b)
    const widest = Math.max(...angles.map((a, i) => (i ? a - angles[i - 1] : a + 2 * Math.PI - angles[angles.length - 1])))
    expect(angles).toHaveLength(4)
    expect(widest).toBeLessThan(Math.PI)
  })

  it.each([[1, room], [12, room], [300, room]])('covers no face with %i on every ring', (n, r) => {
    const people = ['week', 'month', 'season', 'year'].flatMap((id) => crowd(n, id).map((p) => ({ ...p, id: `${id}${p.id}` })))
    const all = stars(people, r)
    for (const a of all) for (const b of all) {
      if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y) - ((a.size + b.size) * r.face) / 2).toBeGreaterThan(-1e-6)
    }
    if (n === 300) expect(all.length).toBeLessThan(people.length)
    expect(around(people, circles, today)).toHaveLength(people.length)
  })
})

describe('phoneOrbit (people-on-a-phone D2)', () => {
  const RHYTHMS = ['week', 'month', 'season', 'year']
  const phone = (people: Person[]) => phoneOrbit(around(people, circles, today), circles)
  const full = (rings: number, n: number) => RHYTHMS.slice(0, rings).flatMap((id) => crowd(n, id).map((p) => ({ ...p, id: `${id}${p.id}` })))

  it.each([1, 2, 3, 4].flatMap((rings) => [1, 2, 7, 300].map((n) => [n, rings])))('covers no face or name with %i people on each of %i rings', (n, count) => {
    const { rings, face } = phone(full(count, n))
    expect(rings).toHaveLength(count)
    const spots = rings.flatMap((r) => [...r.stars, ...(r.more ? [r.at] : [])])
    for (const a of spots) {
      expect(out(a) + face / 2).toBeLessThanOrEqual(500)
      expect(out(a) - face / 2).toBeGreaterThan(50)
      for (const b of spots) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(face)
    }
    for (const r of rings) {
      expect(r.stars.length + r.more).toBe(n)
      expect(r.stars.length).toBeGreaterThan(0)
      // A name is 46 high at the foot of its ring.
      for (const a of spots) expect(Math.abs(a.x - 500) >= (440 + face) / 2 || Math.abs(a.y - 500 - r.radius) >= (30 + face) / 2).toBe(true)
    }
  })

  it('shows who it has been longest with, and has no ring without people', () => {
    const { rings } = phone([...crowd(20), person('long', ['month'], '2020-01-01'), person('now', ['month'], today)])
    expect(rings.map((r) => r.id)).toEqual(['month'])
    const ids = rings[0].stars.map((s) => s.person.id)
    expect(ids).toContain('long')
    expect(ids).not.toContain('now')
    const far = rings[0].stars.find((s) => s.person.id === 'long')!
    expect(out(far)).toBeGreaterThan(rings[0].radius)
  })
})
