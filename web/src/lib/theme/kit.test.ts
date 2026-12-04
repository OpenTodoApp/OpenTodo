// The theme kit's entry point (theme-library D8, task 4.1), in Node with no DOM:
// it reads every shared theme example with the code the app and the server give,
// as the app's own importer does, and derives and checks a theme.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as kit from './kit'
import { readThemeFile } from './files'

const dir = join(__dirname, '../../../../internal/themes/testdata')
const expected = JSON.parse(readFileSync(join(dir, 'expected.json'), 'utf8')) as Record<string, string>

describe('the theme kit', () => {
  it('runs without a document or a window', () => {
    expect(typeof document).toBe('undefined')
    expect(typeof window).toBe('undefined')
  })

  for (const [file, code] of Object.entries(expected)) {
    it(`parses ${file} as ${code}, as the app and the server do; reads it as a file as the importer does`, () => {
      const text = readFileSync(join(dir, file), 'utf8')
      const r = kit.parseTheme(text)
      expect(r.ok ? 'ok' : r.error).toBe(code)
      expect(kit.readTheme(text).ok).toBe(readThemeFile(text).ok)
    })
  }

  it('reads the templates, which carry comments', () => {
    for (const f of readdirSync(join(dir, 'template'))) expect(kit.readTheme(readFileSync(join(dir, 'template', f), 'utf8')).ok).toBe(true)
  })

  it('derives every token and lists contrast failures', () => {
    const r = kit.readTheme(readFileSync(join(dir, 'valid/seeds-only-dark.json'), 'utf8'))
    if (!r.ok) throw new Error(r.error)
    const resolved = kit.deriveTheme(r.doc)
    expect(Object.keys(resolved.tokens).length).toBeGreaterThan(40)
    expect(Array.isArray(kit.checkTheme(resolved))).toBe(true)
  })
})
