// @vitest-environment happy-dom
// The supporter's badge as the app reads it (OpenSpec change supporting-member).
import { beforeEach, describe, expect, it } from 'vitest'
import { readBadge, readLook, shownStamp, stampsOf, supporterPageUrl } from './supporter'
import { captureSupporterKey, setSupporterKey } from './supporterKey'

const key = (payload: unknown) => `OT1.${btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.c2ln`
const badge = (y: number, s?: string[]) => readBadge(key({ a: 'x', y, d: `${y}-12-28`, ...(s && { s }) }))!

describe('a badge', () => {
  it('reads the year, the day and the stamps it can draw, and nothing from a value that is not a key', () => {
    expect(badge(2026, ['helper', 'from-the-future', 'first'])).toEqual({ year: 2026, day: '2026-12-28', special: ['first', 'helper'] })
    for (const bad of [undefined, null, '', 'OT1.', 'OT1.e30.x', 'OT1.!!.x', 'OT1.bnVsbA.x', key({ y: '2026', d: '2026-01-01' }), key({ y: 2026, d: '<b>' })]) expect(readBadge(bad), String(bad)).toBeNull()
  })

  it('has a stamp for each year from the first to now, then the special ones, and never none', () => {
    expect(stampsOf(badge(2026), '2026-12-31')).toEqual(['2026'])
    expect(stampsOf(badge(2026, ['first']), '2028-01-01')).toEqual(['2026', '2027', '2028', 'first'])
    expect(stampsOf(badge(2025), '2026-12-31')).toEqual(['2026'])
    expect(stampsOf(badge(2040), '2040-01-01')).toEqual(['2026'])
    // A device whose clock is behind still shows the year of the badge.
    expect(stampsOf(badge(2027), '2026-12-31')).toEqual(['2027'])
  })

  it('shows the newest year until another is chosen, and falls back when the choice is not theirs', () => {
    const b = badge(2027, ['first'])
    expect(shownStamp(b, readLook(null))).toBe('2027')
    expect(shownStamp(b, readLook({ supporter_look: '{"stamp":"first"}' }))).toBe('first')
    expect(shownStamp(b, readLook({ supporter_look: '{"stamp":"2026"}' }))).toBe('2027')
    for (const bad of ['', 'x', 'null', '[]', '{"stamp":4,"name":"no"}']) expect(readLook({ supporter_look: bad })).toEqual({ stamp: null, name: true, days: true })
  })

  it('opens the page with the address and the code in the fragment only', () => {
    const u = new URL(supporterPageUrl('abc', 'http://192.168.1.2:8080'))
    expect([u.origin, u.pathname, u.search, u.hash]).toEqual(['https://badges.open-todo.app', '/', '', '#from=http%3A%2F%2F192.168.1.2%3A8080&account=abc'])
  })
})

describe('a key in the address', () => {
  beforeEach(() => { setSupporterKey(null); history.replaceState(null, '', '/') })

  it('leaves the address, waits in this tab only, and is forgotten once closed', () => {
    history.replaceState(null, '', '/settings/about?x=1#supporter=OT1.a.b')
    captureSupporterKey()
    expect(location.pathname + location.search + location.hash).toBe('/settings/about?x=1')
    expect(sessionStorage.getItem('opentodo.supporterKey')).toBe('OT1.a.b')
    expect(JSON.stringify(localStorage)).not.toContain('OT1')
    setSupporterKey(null)
    expect(sessionStorage.getItem('opentodo.supporterKey')).toBeNull()
  })

  it('leaves another fragment alone', () => {
    history.replaceState(null, '', '/projects#archived')
    captureSupporterKey()
    expect(location.hash).toBe('#archived')
  })
})
