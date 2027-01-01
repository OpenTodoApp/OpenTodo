import { describe, expect, it } from 'vitest'
import vectors from './apps.vectors.json'
import { addApp, type AppEntry, appProblem, cleanAppUrl, parseApps, removeApp, shownApps, yourApps } from './apps'

describe('app vectors (shared with internal/sync)', () => {
  it('addresses', () => {
    for (const c of vectors.clean) expect(cleanAppUrl(c.url), c.url).toBe(c.clean)
  })
  it('the entries to show', () => {
    for (const c of vectors.shown) expect(shownApps(parseApps(c.value)).map((a) => a.url), c.value).toEqual(c.shown)
  })
  it('an address of more than 500 characters is refused', () => {
    expect(cleanAppUrl('https://a.example/' + 'x'.repeat(482))).not.toBeNull()
    expect(cleanAppUrl('https://a.example/' + 'x'.repeat(483))).toBeNull()
  })
})

describe('your apps', () => {
  const of = (...list: [string, string, boolean?][]) => yourApps(list.map(([app, url, off]) => ({ app, url, by: '', off })))

  it('come in one order, Family, Read, Wall, then by address, with the host only when an app is there twice', () => {
    expect(of(['wall', 'https://w.example'], ['read', 'https://r.example'], ['family', 'https://b.example:8443/home/'], ['family', 'http://a.example'])).toEqual([
      { app: 'family', url: 'http://a.example', name: 'OpenTodo Family (a.example)' },
      { app: 'family', url: 'https://b.example:8443/home', name: 'OpenTodo Family (b.example:8443)' },
      { app: 'read', url: 'https://r.example', name: 'OpenTodo Read' },
      { app: 'wall', url: 'https://w.example', name: 'OpenTodo Wall' },
    ])
  })
  it('leave out a removed app, one this version does not know, and an address that is not one', () => {
    expect(of(['read', 'https://r.example', true], ['people', 'https://p.example'], ['constructor', 'https://c.example'], ['family', 'javascript:alert(1)'])).toEqual([])
    expect(yourApps(parseApps(undefined))).toEqual([])
  })
})

describe('editing by hand', () => {
  const people: AppEntry = { app: 'people', url: 'https://p.example', by: '' }
  const read: AppEntry = { app: 'read', url: 'https://r.example', by: 't1' }

  it('an app that added itself is marked removed, one added by hand goes, an unknown one stays', () => {
    expect(removeApp([people, read], 'read', 'https://r.example')).toEqual([people, { ...read, off: true }])
    expect(removeApp([people, { ...read, by: '' }], 'read', 'https://r.example')).toEqual([people])
  })
  it('adding the same address again brings a removed app back', () => {
    expect(addApp([{ ...read, off: true }], 'read', 'https://R.example/')).toEqual([read])
  })
  it('says what is wrong', () => {
    const full = Array.from({ length: 12 }, (_, i): AppEntry => ({ app: 'read', url: `https://r${i}.example`, by: 't' }))
    expect(appProblem([], 'read', 'read.example.com')).toBe('invalid')
    expect(appProblem([read], 'read', 'https://r.example/')).toBe('duplicate')
    expect(appProblem(full, 'family', 'https://f.example')).toBe('full')
    const room = full.map((a, i) => (i === 3 ? { ...a, off: true } : a))
    expect(appProblem(room, 'family', 'https://f.example')).toBeNull()
    expect(addApp(room, 'family', 'https://f.example').map((a) => a.url)).toEqual([...full.filter((_, i) => i !== 3).map((a) => a.url), 'https://f.example'])
  })
})
