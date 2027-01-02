import { describe, expect, it } from 'vitest'
import { androidTaskIntent, taskPageId, withAppBanner } from './appBanner'
import vectors from './appBanner.vectors.json'

describe('the app banner on a task page', () => {
  it('carries the tag the server carries for the same address (shared vectors)', () => {
    for (const { path, tag } of vectors.pages) {
      const url = new URL(vectors.origin + path)
      const id = taskPageId(url.pathname)
      if (tag === null) {
        expect(id, path).toBeNull()
        continue
      }
      expect(id, path).not.toBeNull()
      expect(withAppBanner('<head><title>OpenTodo</title></head>', vectors.origin, id!, url.searchParams.has('complete')), path).toBe(`<head>${tag}<title>OpenTodo</title></head>`)
    }
  })

  it('hands Android the same task address as Safari, with a fixed package and install fallback', () => {
    for (const { path, tag } of vectors.pages) {
      const url = new URL(vectors.origin + path)
      const link = androidTaskIntent(url, url.searchParams.has('complete'))
      const argument = tag?.match(/app-argument=([^"]+)/)?.[1]
      const store = encodeURIComponent('https://play.google.com/store/apps/details?id=app.opentodo')
      expect(link, path).toBe(argument ? `intent://open?url=${encodeURIComponent(argument)}#Intent;scheme=opentodo;package=app.opentodo;S.browser_fallback_url=${store};end` : null)
    }
  })

  it('refuses ambiguous Android links and cannot inject extra intent fields', () => {
    for (const path of ['/task/a%5cb', '/task/%00', '/task/%ff', '/task/%252f', '/task/' + 'a'.repeat(65)]) {
      expect(androidTaskIntent(new URL(vectors.origin + path), false), path).toBeNull()
    }
    const url = new URL('https://other.example.org:8443/task/a%23Intent%3Bend?add=x&x=secret#private')
    const link = androidTaskIntent(url, false)!
    expect(link.split('#Intent;')).toHaveLength(2)
    expect(new URL(link).searchParams.get('url')).toBe('https://other.example.org:8443/task/a%23Intent%3Bend')
    expect(link).not.toContain('secret')
    expect(link).not.toContain('private')
  })

  it('reads no id from a broken escape', () => {
    expect(taskPageId('/task/%E0')).toBeNull()
  })

  it('leaves a page without a head as it is', () => {
    expect(withAppBanner('no head', 'https://todo.example.com', 'abc')).toBe('no head')
  })
})
